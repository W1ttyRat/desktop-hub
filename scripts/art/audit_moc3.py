# Prints object counts and parameter ids of exported .moc3 files, to check them against the Cubism FREE caps.
import struct
import sys
from pathlib import Path

CAPS = {"parameters": 30, "art meshes": 100, "deformers": 50}
# Section table starts after the 64-byte header (4-byte offsets). Slot 0 is the count table, slot 50 the parameter
# ids (64 bytes each). Layout checked for moc3 v3 only.
PARAM_IDS_SLOT = 50
FIELDS = ["parts", "deformers", "warp deformers", "rotation deformers", "art meshes", "parameters"]


def audit(path: Path) -> None:
    data = path.read_bytes()
    if data[:4] != b"MOC3":
        print(f"{path}: not a moc3 file")
        return
    version = data[4]
    if version != 3 or len(data) < 64 + 4 * (PARAM_IDS_SLOT + 1):
        print(f"{path}: unsupported moc3 v{version} or truncated file")
        return
    (table,) = struct.unpack_from("<I", data, 64)
    counts = dict(zip(FIELDS, struct.unpack_from("<6I", data, table)))
    (ids,) = struct.unpack_from("<I", data, 64 + 4 * PARAM_IDS_SLOT)
    params = sorted(
        data[ids + 64 * i : ids + 64 * (i + 1)].split(b"\x00")[0].decode() for i in range(counts["parameters"])
    )
    flags = [f"{k} {counts[k]}/{c}" + (" OVER" if counts[k] > c else "") for k, c in CAPS.items()]
    print(f"{path.parent.name}: moc3 v{version}, parts {counts['parts']}, warp {counts['warp deformers']}, "
          f"rotation {counts['rotation deformers']}; " + ", ".join(flags))
    print("  " + " ".join(params))


if __name__ == "__main__":
    args = sys.argv[1:] or [str(p) for p in sorted(Path("resources/live2d").glob("*/*.moc3"))]
    for a in args:
        try:
            audit(Path(a))
        except (OSError, struct.error, UnicodeDecodeError) as e:
            print(f"{a}: cannot audit ({e})")
