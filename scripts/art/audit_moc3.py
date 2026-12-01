# Prints object counts and parameter ids of exported .moc3 files, to check them against the Cubism FREE caps.
import re
import struct
import sys
from pathlib import Path

CAPS = {"parameters": 30, "art meshes": 100, "deformers": 50}
# Count table at the offset stored in the first slot of the section table (moc3 header is 64 bytes).
FIELDS = ["parts", "deformers", "warp deformers", "rotation deformers", "art meshes", "parameters"]


def audit(path: Path) -> None:
    data = path.read_bytes()
    if data[:4] != b"MOC3":
        print(f"{path}: not a moc3 file")
        return
    version = data[4]
    (table,) = struct.unpack_from("<I", data, 64)
    counts = dict(zip(FIELDS, struct.unpack_from("<6I", data, table)))
    params = sorted({m.decode() for m in re.findall(rb"Param[A-Za-z0-9_]{1,50}", data)})
    flags = [f"{k} {counts[k]}/{c}" + (" OVER" if counts[k] > c else "") for k, c in CAPS.items()]
    print(f"{path.parent.name}: moc3 v{version}, parts {counts['parts']}, warp {counts['warp deformers']}, "
          f"rotation {counts['rotation deformers']}; " + ", ".join(flags))
    print("  " + " ".join(params))


if __name__ == "__main__":
    args = sys.argv[1:] or [str(p) for p in sorted(Path("resources/live2d").glob("*/*.moc3"))]
    for a in args:
        audit(Path(a))
