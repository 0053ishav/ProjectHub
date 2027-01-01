"use client";

import { useEffect } from "react";
import type { Block } from "@blocknote/core";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";

type Note = { id: string; content: string; document: Block[] | null };

export function BlockEditor({
  note,
  theme,
  onChange,
}: {
  note: Note;
  theme: "light" | "dark";
  onChange: (document: Block[], markdown: string) => void;
}) {
  const editor = useCreateBlockNote(
    { initialContent: note.document?.length ? note.document : undefined },
    [note.id],
  );

  useEffect(() => {
    if (!note.document?.length && note.content.trim()) {
      const blocks = editor.tryParseMarkdownToBlocks(note.content);
      if (blocks.length) editor.replaceBlocks(editor.document, blocks);
    }
  }, [editor, note.id]);

  return (
    <BlockNoteView
      editor={editor}
      theme={theme}
      onChange={(changedEditor) =>
        onChange(changedEditor.document as Block[], changedEditor.blocksToMarkdownLossy())
      }
    />
  );
}
