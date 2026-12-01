// A row of image thumbnails: in a sent message, or in the prompt box with remove buttons.
import type { ChatImage } from "@shared/chat/images";
import { imageSrc } from "./prepareImage";

export function ImageStrip({
  images,
  onRemove,
}: {
  images: ChatImage[];
  onRemove?: (index: number) => void;
}): React.JSX.Element {
  return (
    <ul className={onRemove ? "img-strip drafts" : "img-strip"}>
      {images.map((image, i) => (
        <li key={i}>
          {/* Not draggable: dropped back on the chat it would be attached again. */}
          <img
            src={imageSrc(image)}
            alt={`Attached image ${i + 1}`}
            draggable={false}
          />
          {onRemove && (
            <button
              className="img-remove"
              aria-label={`Remove image ${i + 1}`}
              title="Remove"
              onClick={() => onRemove(i)}
            >
              x
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
