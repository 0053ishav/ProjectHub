import { createSign } from "node:crypto";

const DEFAULT_API_ROOT = "https://api.github.com";
const DEFAULT_OAUTH_ROOT = "https://github.com";
const APP_JWT_LIFETIME_SECONDS = 9 * 60;
const MAX_PAGE_COUNT = 100;

export class GitHubAppAuthError extends Error {
  constructor(message, { code = "GITHUB_APP_AUTH_ERROR", status = null, retryAfter = null } = {}) {
    super(message);
    this.name = "GitHubAppAuthError";
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function requireToken(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(label + " is required.");
  }
  return value.trim();
}

function requirePositiveId(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(label + " must be a positive safe integer.");
  }
  return value;
}

function encodeBase64Url(value) {
  return Buffer.from(value).toString("base64url");
}

function parseJsonResponse(response, operation) {
  return response.json().catch(() => {
    throw new GitHubAppAuthError("GitHub returned an invalid response during " + operation + ".", {
      code: "INVALID_GITHUB_RESPONSE",
      status: response.status,
    });
  });
}

function classifyHttpError(response, operation) {
  const retryAfter = response.headers?.get("retry-after") ?? null;
  const remaining = response.headers?.get("x-ratelimit-remaining");
  const rateLimited = response.status === 429 ||
    (response.status === 403 && (remaining === "0" || retryAfter !== null));

  if (rateLimited) {
    return new GitHubAppAuthError("GitHub API rate limit reached during " + operation + ".", {
      code: "RATE_LIMITED",
      status: response.status,
      retryAfter,
    });
  }
  if (response.status === 401) {
    return new GitHubAppAuthError("GitHub authorization is missing, invalid, or expired.", {
      code: "UNAUTHENTICATED",
      status: 401,
    });
  }
  if (response.status === 403) {
    return new GitHubAppAuthError("GitHub denied the requested operation.", {
      code: "FORBIDDEN",
      status: 403,
    });
  }
  if (response.status === 404) {
    return new GitHubAppAuthError("The GitHub resource was not found or is inaccessible.", {
      code: "NOT_FOUND_OR_INACCESSIBLE",
      status: 404,
    });
  }
  if (response.status >= 500) {
    return new GitHubAppAuthError("GitHub is temporarily unavailable.", {
      code: "GITHUB_UNAVAILABLE",
      status: response.status,
    });
  }
  return new GitHubAppAuthError("GitHub request failed during " + operation + ".", {
    code: "GITHUB_REQUEST_FAILED",
    status: response.status,
  });
}

function nextPageUrl(response, apiOrigin) {
  const link = response.headers?.get("link");
  if (!link) return null;

  const match = link.match(/<([^>]+)>;\s*rel="next"/);
  if (!match) return null;

  let url;
  try {
    url = new URL(match[1]);
  } catch {
    throw new GitHubAppAuthError("GitHub returned an invalid pagination link.", {
      code: "INVALID_GITHUB_RESPONSE",
    });
  }
  if (url.origin !== apiOrigin) {
    throw new GitHubAppAuthError("GitHub returned an unsafe pagination link.", {
      code: "INVALID_GITHUB_RESPONSE",
    });
  }
  return url.toString();
}

export function createGitHubAppAuthAdapter({
  appId,
  privateKey,
  clientId,
  clientSecret,
  fetchImpl = globalThis.fetch,
  apiRoot = DEFAULT_API_ROOT,
  oauthRoot = DEFAULT_OAUTH_ROOT,
  now = () => Date.now(),
} = {}) {
  const normalizedAppId = requireToken(String(appId ?? ""), "GitHub App ID");
  const normalizedPrivateKey = requireToken(privateKey, "GitHub App private key");
  const normalizedClientId = requireToken(clientId, "GitHub App client ID");
  const normalizedClientSecret = requireToken(clientSecret, "GitHub App client secret");

  if (!/^\d+$/.test(normalizedAppId) || !Number.isSafeInteger(Number(normalizedAppId)) ||
      Number(normalizedAppId) <= 0) {
    throw new TypeError("GitHub App ID must be a positive integer.");
  }
  if (typeof fetchImpl !== "function" || typeof now !== "function") {
    throw new TypeError("fetchImpl and now must be functions.");
  }

  const normalizedApiRoot = new URL(apiRoot);
  const normalizedOAuthRoot = new URL(oauthRoot);
  if (normalizedApiRoot.protocol !== "https:" || normalizedOAuthRoot.protocol !== "https:") {
    throw new TypeError("GitHub API and OAuth roots must use HTTPS.");
  }

  function createAppJwt() {
    const issuedAt = Math.floor(now() / 1000) - 60;
    const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const payload = encodeBase64Url(JSON.stringify({
      iat: issuedAt,
      exp: issuedAt + APP_JWT_LIFETIME_SECONDS,
      iss: normalizedAppId,
    }));
    const unsigned = header + "." + payload;
    let signature;
    try {
      const signer = createSign("RSA-SHA256");
      signer.update(unsigned);
      signer.end();
      signature = signer.sign(normalizedPrivateKey);
    } catch {
      throw new GitHubAppAuthError("GitHub App private key could not sign an application token.", {
        code: "INVALID_APP_PRIVATE_KEY",
      });
    }
    return unsigned + "." + signature.toString("base64url");
  }

  async function requestJson(url, {
    operation,
    token,
    method = "GET",
    body,
    accept = "application/vnd.github+json",
    contentType = "application/json",
  }) {
    const headers = { Accept: accept };
    if (token) headers.Authorization = "Bearer " + token;
    if (method !== "GET") headers["Content-Type"] = contentType;
    if (accept === "application/vnd.github+json") {
      headers["X-GitHub-Api-Version"] = "2022-11-28";
    }

    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers,
        ...(body === undefined ? {} : { body }),
      });
    } catch {
      throw new GitHubAppAuthError("GitHub could not be reached during " + operation + ".", {
        code: "NETWORK_ERROR",
      });
    }

    if (!response.ok) throw classifyHttpError(response, operation);
    return { data: await parseJsonResponse(response, operation), response };
  }

  async function collectPages(firstUrl, { token, operation, collectionKey }) {
    const items = [];
    let url = firstUrl;
    let pages = 0;

    while (url) {
      pages += 1;
      if (pages > MAX_PAGE_COUNT) {
        throw new GitHubAppAuthError("GitHub pagination exceeded the safety limit.", {
          code: "PAGINATION_LIMIT",
        });
      }

      const { data, response } = await requestJson(url, { token, operation });
      if (!Array.isArray(data?.[collectionKey])) {
        throw new GitHubAppAuthError("GitHub returned an invalid " + collectionKey + " collection.", {
          code: "INVALID_GITHUB_RESPONSE",
          status: response.status,
        });
      }
      items.push(...data[collectionKey]);
      url = nextPageUrl(response, normalizedApiRoot.origin);
    }

    return items;
  }

  return Object.freeze({
    createAppJwt,

    async exchangeUserCode({ code, redirectUri } = {}) {
      const authorizationCode = requireToken(code, "GitHub authorization code");
      const form = new URLSearchParams({
        client_id: normalizedClientId,
        client_secret: normalizedClientSecret,
        code: authorizationCode,
      });
      if (redirectUri !== undefined) {
        const redirect = new URL(requireToken(redirectUri, "Redirect URI"));
        if (redirect.protocol !== "https:" &&
            !(redirect.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(redirect.hostname))) {
          throw new TypeError("Redirect URI must use HTTPS, except for localhost development.");
        }
        form.set("redirect_uri", redirect.toString());
      }

      const { data } = await requestJson(
        normalizedOAuthRoot.origin + "/login/oauth/access_token",
        {
          operation: "exchanging the authorization code",
          method: "POST",
          body: form.toString(),
          accept: "application/json",
          contentType: "application/x-www-form-urlencoded",
        },
      );

      if (typeof data.access_token !== "string" || !data.access_token ||
          data.error) {
        throw new GitHubAppAuthError("GitHub did not issue a user access token.", {
          code: "OAUTH_EXCHANGE_FAILED",
        });
      }
      return Object.freeze({
        accessToken: data.access_token,
        tokenType: typeof data.token_type === "string" ? data.token_type : "bearer",
        scope: typeof data.scope === "string" ? data.scope : "",
      });
    },

    async getAuthenticatedUser(userAccessToken) {
      const token = requireToken(userAccessToken, "GitHub user access token");
      const { data } = await requestJson(normalizedApiRoot.origin + "/user", {
        operation: "reading the authenticated user",
        token,
      });
      if (!Number.isSafeInteger(data.id) || data.id <= 0 || typeof data.login !== "string") {
        throw new GitHubAppAuthError("GitHub returned an invalid authenticated user.", {
          code: "INVALID_GITHUB_RESPONSE",
        });
      }
      return Object.freeze({ id: data.id, login: data.login, avatarUrl: data.avatar_url ?? null });
    },

    async listUserInstallations(userAccessToken) {
      const token = requireToken(userAccessToken, "GitHub user access token");
      const items = await collectPages(
        normalizedApiRoot.origin + "/user/installations?per_page=100",
        { token, operation: "listing user installations", collectionKey: "installations" },
      );
      return Object.freeze(items.map((item) => {
        if (!Number.isSafeInteger(item.id) || item.id <= 0 ||
            typeof item.account?.login !== "string") {
          throw new GitHubAppAuthError("GitHub returned an invalid installation.", {
            code: "INVALID_GITHUB_RESPONSE",
          });
        }
        return Object.freeze({
          id: item.id,
          accountLogin: item.account.login,
          accountType: item.target_type ?? null,
          repositorySelection: item.repository_selection ?? null,
        });
      }));
    },

    async getInstallation(installationId) {
      const id = requirePositiveId(installationId, "Installation ID");
      const { data } = await requestJson(
        normalizedApiRoot.origin + "/app/installations/" + id,
        {
          operation: "reading a GitHub App installation",
          token: createAppJwt(),
        },
      );
      if (!Number.isSafeInteger(data.id) || data.id !== id ||
          typeof data.account?.login !== "string" ||
          !["all", "selected"].includes(data.repository_selection)) {
        throw new GitHubAppAuthError("GitHub returned an invalid installation.", {
          code: "INVALID_GITHUB_RESPONSE",
        });
      }
      return Object.freeze({
        id: data.id,
        accountLogin: data.account.login,
        accountType: data.target_type ?? null,
        repositorySelection: data.repository_selection,
        suspendedAt: data.suspended_at ?? null,
      });
    },

    async createInstallationToken(installationId, { repositoryIds } = {}) {
      const id = requirePositiveId(installationId, "Installation ID");
      if (repositoryIds !== undefined &&
          (!Array.isArray(repositoryIds) || repositoryIds.length === 0 ||
           repositoryIds.length > 500 ||
           repositoryIds.some((repositoryId) => !Number.isSafeInteger(repositoryId) || repositoryId <= 0) ||
           new Set(repositoryIds).size !== repositoryIds.length)) {
        throw new TypeError("repositoryIds must contain 1–500 unique positive repository IDs.");
      }

      const body = { permissions: { contents: "read", metadata: "read" } };
      if (repositoryIds !== undefined) body.repository_ids = repositoryIds;

      const { data } = await requestJson(
        normalizedApiRoot.origin + "/app/installations/" + id + "/access_tokens",
        {
          operation: "creating an installation access token",
          method: "POST",
          token: createAppJwt(),
          body: JSON.stringify(body),
        },
      );

      if (typeof data.token !== "string" || !data.token ||
          typeof data.expires_at !== "string" || !Number.isFinite(Date.parse(data.expires_at))) {
        throw new GitHubAppAuthError("GitHub returned an invalid installation token.", {
          code: "INVALID_GITHUB_RESPONSE",
        });
      }
      return Object.freeze({ token: data.token, expiresAt: data.expires_at });
    },

    async listInstallationRepositories(installationToken) {
      const token = requireToken(installationToken, "GitHub installation access token");
      const items = await collectPages(
        normalizedApiRoot.origin + "/installation/repositories?per_page=100",
        { token, operation: "listing installation repositories", collectionKey: "repositories" },
      );
      return Object.freeze(items.map((item) => {
        if (!Number.isSafeInteger(item.id) || item.id <= 0 ||
            typeof item.full_name !== "string" || typeof item.name !== "string" ||
            typeof item.owner?.login !== "string") {
          throw new GitHubAppAuthError("GitHub returned an invalid repository.", {
            code: "INVALID_GITHUB_RESPONSE",
          });
        }
        return Object.freeze({
          id: item.id,
          name: item.name,
          fullName: item.full_name,
          owner: item.owner.login,
          private: item.private === true,
          defaultBranch: typeof item.default_branch === "string" ? item.default_branch : null,
        });
      }));
    },
  });
}
