#!/usr/bin/env python3
"""Check that the committed demo pack still matches what the generator produces.

Workbook bytes are not comparable — openpyxl stamps each file with the current
time — so this compares the parsed cell values instead, which is what actually
has to stay stable.

    python scripts/verify_demo_reports.py [--reports demo_reports]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from openpyxl import load_workbook

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = PROJECT_ROOT / "app" / "backend"
sys.path.insert(0, str(BACKEND_ROOT))

from app.services.demo_data.excel_writer import write_demo_reports  # noqa: E402
from app.services.demo_data.scenario import build_demo_dataset  # noqa: E402


def read_cells(path: Path) -> dict[str, list[list[object]]]:
    workbook = load_workbook(path, data_only=True)
    try:
        return {
            sheet.title: [list(row) for row in sheet.iter_rows(values_only=True)]
            for sheet in workbook.worksheets
        }
    finally:
        workbook.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="校验演示报表可复现")
    parser.add_argument("--reports", type=Path, default=PROJECT_ROOT / "demo_reports")
    args = parser.parse_args()

    committed_dir: Path = args.reports.expanduser().resolve()
    committed = sorted(committed_dir.glob("*.xlsx"))
    if not committed:
        print(f"未找到任何报表文件：{committed_dir}")
        return 1

    with TemporaryDirectory() as tmp:
        regenerated_dir = Path(tmp)
        write_demo_reports(build_demo_dataset(), regenerated_dir)
        regenerated = sorted(regenerated_dir.glob("*.xlsx"))

        committed_names = [path.name for path in committed]
        regenerated_names = [path.name for path in regenerated]
        if committed_names != regenerated_names:
            print("文件清单不一致。")
            print(f"仓库内：{len(committed_names)} 个，重新生成：{len(regenerated_names)} 个")
            print(f"仅在仓库内：{sorted(set(committed_names) - set(regenerated_names))}")
            print(f"仅在新生成：{sorted(set(regenerated_names) - set(committed_names))}")
            return 1

        for path in committed:
            if read_cells(path) != read_cells(regenerated_dir / path.name):
                print(f"内容不一致：{path.name}")
                print("生成器可能引入了非确定性，请检查随机种子与浮点计算顺序。")
                return 1

    print(f"演示报表可复现：{len(committed)} 份文件内容完全一致。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
