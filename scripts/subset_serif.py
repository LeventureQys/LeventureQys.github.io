"""按需手动刷新中文衬线字体子集。未收录的新字会由系统字体回退显示。

安装依赖  python -m pip install "fonttools[woff]"
下载源字体  https://github.com/google/fonts/raw/main/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf
在仓库根目录运行  python scripts/subset_serif.py "路径/NotoSerifSC[wght].ttf"
"""

import argparse
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parents[1]


def character_sets():
    head = set("首页文章归档标签分类搜索全部最新文章置顶目录分钟阅读更多专题上下一篇页关于系列")
    for start, end in [(0x3000, 0x303F), (0xFF01, 0xFF5F), (0x2010, 0x2027)]:
        head.update(map(chr, range(start, end + 1)))
    body = set()
    for path in (ROOT / "content").rglob("*.md"):
        text = path.read_text(encoding="utf-8-sig")
        body.update(c for c in text if ord(c) > 0x3000)
        for line in text.splitlines():
            if line.startswith(("title:", "tags:", "categories:", "series:")):
                head.update(c for c in line if ord(c) > 0x3000)
    return {"head": head, "body": body - head}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("source", help="本地 NotoSerifSC[wght].ttf 文件")
    args = parser.parse_args()
    for name, characters in character_sets().items():
        output = ROOT / "static" / "fonts" / f"noto-serif-sc-{name}.woff2"
        subset.main([
            args.source, f"--output-file={output}", "--text=" + "".join(sorted(characters)),
            "--flavor=woff2", "--no-hinting", "--layout-features=kern,locl,palt,halt,pwid",
        ])
