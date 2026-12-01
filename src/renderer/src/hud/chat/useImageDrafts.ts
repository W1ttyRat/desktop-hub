// The images waiting in the prompt box, filled by paste and by dropping files on the chat.
import { useState } from "react";
import { MAX_IMAGES, type ChatImage } from "@shared/chat/images";
import { prepareImage } from "./prepareImage";

export interface ImageDrafts {
  images: ChatImage[];
  /** True while files are dragged over the chat. */
  over: boolean;
  add(files: File[]): void;
  remove(index: number): void;
  clear(): void;
  /** Puts a rewound message's images back, unless others are already waiting. */
  restore(images: ChatImage[]): void;
  dropProps: Pick<
    React.HTMLAttributes<HTMLElement>,
    "onDragOver" | "onDragLeave" | "onDrop"
  >;
}

const hasFiles = (e: React.DragEvent): boolean =>
  e.dataTransfer.types.includes("Files");

export function useImageDrafts(
  disabled: boolean,
  onError: (message: string | null) => void,
): ImageDrafts {
  const [images, setImages] = useState<ChatImage[]>([]);
  const [over, setOver] = useState(false);

  const add = (files: File[]): void => {
    if (disabled || !files.length) return;
    onError(null);
    void (async () => {
      // One at a time keeps the order and the memory use of large files low.
      for (const file of files) {
        try {
          const image = await prepareImage(file);
          setImages((now) => {
            if (now.length < MAX_IMAGES) return [...now, image];
            onError(`A message can have at most ${MAX_IMAGES} images.`);
            return now;
          });
        } catch (e) {
          onError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
  };

  return {
    images,
    over,
    add,
    remove: (index) => setImages((now) => now.filter((_, i) => i !== index)),
    clear: () => setImages([]),
    restore: (back) => setImages((now) => (now.length ? now : back)),
    dropProps: {
      onDragOver: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = disabled ? "none" : "copy";
        setOver(!disabled);
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setOver(false);
      },
      onDrop: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        add([...e.dataTransfer.files]);
      },
    },
  };
}
