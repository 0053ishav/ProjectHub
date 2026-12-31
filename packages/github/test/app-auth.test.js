import test from "node:test";
import assert from "node:assert/strict";
import { createSign, createVerify, generateKeyPairSync } from "node:crypto";
import {
  createGitHubAppAuthAdapter,
  GitHubAppAuthError,
} from "../src/index.js";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

function adapter(fetchImpl, overrides = {}) {
  return createGitHubAppAuthAdapter({
    appId: "12345",
    privateKey,
    clientId: "Iv1.example",
    clientSecret: "client-secret",
    fetchImpl,
    now: () => 1_800_000_000_000,
    ...overrides,
  });
}

function jsonResponse(data, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

test("creates a short-lived RS256 GitHub App JWT", () => {
  const auth = adapter(async () => jsonResponse({}));
  const token = auth.createAppJwt();
  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
  const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8"));
  const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  const verifier = createVerify("RSA-SHA256");
  verifier.update(encodedHeader + "." + encodedPayload);
  verifier.end();

  assert.deepEqual(header, { alg: "RS256", typ: "JWT" });
  assert.equal(payload.iss, "12345");
  assert.equal(payload.iat, 1_799_999_940);
  assert.equal(payload.exp - payload.iat, 540);
  assert.equal(verifier.verify(publicKey, Buffer.from(encodedSignature, "base64url")), true);
});

test("exchanges an OAuth code without exposing credentials in the URL", async () => {
  let request;
  const auth = adapter(async (url, options) => {
    request = { url, options };
    return jsonResponse({ access_token: "user-token", token_type: "bearer", scope: "read:user" });
  });

  const result = await auth.exchangeUserCode({
    code: "temporary-code",
    redirectUri: "https://project-hub.example/api/auth/callback",
  });

  assert.equal(request.url, "https://github.com/login/oauth/access_token");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.headers["Content-Type"], "application/x-www-form-urlencoded");
  assert.equal(request.options.headers.Accept, "application/json");
  assert.match(request.options.body, /client_secret=client-secret/);
  assert.match(request.options.body, /code=temporary-code/);
  assert.equal(result.accessToken, "user-token");
  assert.equal(result.scope, "read:user");
});

test("rejects non-HTTPS redirect URIs outside localhost", async () => {
  const auth = adapter(async () => jsonResponse({ access_token: "token" }));
  await assert.rejects(
    auth.exchangeUserCode({ code: "code", redirectUri: "http://example.com/callback" }),
    TypeError,
  );
});

test("creates least-privilege installation tokens scoped to selected repositories", async () => {
  let request;
  const auth = adapter(async (url, options) => {
    request = { url, options };
    return jsonResponse({
      token: "installation-token",
      expires_at: "2027-01-01T00:00:00Z",
    });
  });

  const result = await auth.createInstallationToken(987, { repositoryIds: [12, 34] });
  const body = JSON.parse(request.options.body);
  const jwt = request.options.headers.Authorization.slice("Bearer ".length);
  const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));

  assert.equal(request.url, "https://api.github.com/app/installations/987/access_tokens");
  assert.deepEqual(body, {
    permissions: { contents: "read", metadata: "read" },
    repository_ids: [12, 34],
  });
  assert.equal(payload.iss, "12345");
  assert.equal(result.token, "installation-token");
  assert.equal(result.expiresAt, "2027-01-01T00:00:00Z");
  assert.equal(Object.isFrozen(result), true);
});

test("rejects invalid installation and repository identifiers", async () => {
  const auth = adapter(async () => jsonResponse({}));
  await assert.rejects(auth.createInstallationToken(0), TypeError);
  await assert.rejects(
    auth.createInstallationToken(12, { repositoryIds: [1, 1] }),
    TypeError,
  );
});

test("returns normalized authenticated user and paginated installations", async () => {
  const calls = [];
  const auth = adapter(async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/user")) {
      return jsonResponse({ id: 7, login: "octocat", avatar_url: "https://avatars.example/7" });
    }
    if (url.endsWith("per_page=100")) {
      return jsonResponse(
        { installations: [{ id: 101, account: { login: "octo-org" }, target_type: "Organization", repository_selection: "selected" }] },
        { headers: { link: '<https://api.github.com/user/installations?per_page=100&page=2>; rel="next"' } },
      );
    }
    return jsonResponse({
      installations: [{ id: 102, account: { login: "octocat" }, target_type: "User", repository_selection: "all" }],
    });
  });

  const user = await auth.getAuthenticatedUser("user-token");
  const installations = await auth.listUserInstallations("user-token");

  assert.deepEqual(user, {
    id: 7,
    login: "octocat",
    avatarUrl: "https://avatars.example/7",
  });
  assert.deepEqual(installations, [
    { id: 101, accountLogin: "octo-org", accountType: "Organization", repositorySelection: "selected" },
    { id: 102, accountLogin: "octocat", accountType: "User", repositorySelection: "all" },
  ]);
  assert.equal(calls.length, 3);
});

test("lists normalized repositories from an installation", async () => {
  const auth = adapter(async () => jsonResponse({
    total_count: 1,
    repositories: [{
      id: 55,
      name: "project",
      full_name: "octo-org/project",
      owner: { login: "octo-org" },
      private: true,
      default_branch: "main",
    }],
  }));

  const repositories = await auth.listInstallationRepositories("installation-token");
  assert.deepEqual(repositories, [{
    id: 55,
    name: "project",
    fullName: "octo-org/project",
    owner: "octo-org",
    private: true,
    defaultBranch: "main",
  }]);
});

test("classifies GitHub rate limits without leaking response bodies", async () => {
  const auth = adapter(async () => new Response("sensitive upstream body", {
    status: 403,
    headers: { "x-ratelimit-remaining": "0", "retry-after": "30" },
  }));

  await assert.rejects(
    auth.getAuthenticatedUser("user-token"),
    (error) => error instanceof GitHubAppAuthError &&
      error.code === "RATE_LIMITED" &&
      error.retryAfter === "30" &&
      !error.message.includes("sensitive upstream body"),
  );
});

test("reads and normalizes an installation using an App JWT", async () => {
  let request;
  const auth = adapter(async (url, options) => {
    request = { url, options };
    return jsonResponse({
      id: 987,
      account: { login: "octo-org" },
      target_type: "Organization",
      repository_selection: "selected",
      suspended_at: null,
    });
  });

  const installation = await auth.getInstallation(987);
  const jwt = request.options.headers.Authorization.slice("Bearer ".length);
  const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));

  assert.equal(request.url, "https://api.github.com/app/installations/987");
  assert.equal(payload.iss, "12345");
  assert.deepEqual(installation, {
    id: 987,
    accountLogin: "octo-org",
    accountType: "Organization",
    repositorySelection: "selected",
    suspendedAt: null,
  });
  assert.equal(Object.isFrozen(installation), true);
});

test("rejects an installation response with an invalid identity", async () => {
  const auth = adapter(async () => jsonResponse({
    id: 123,
    account: { login: "octo-org" },
    repository_selection: "unknown",
  }));
  await assert.rejects(
    auth.getInstallation(987),
    (error) => error instanceof GitHubAppAuthError && error.code === "INVALID_GITHUB_RESPONSE",
  );
});
