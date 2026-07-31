#!/usr/bin/env python3
"""Regenerate the synthetic demo report pack.

    python scripts/generate_demo_reports.py [--output demo_reports] [--clean]

Output is deterministic: the same 42 monthly workbooks (2023-01 .. 2026-06) are
produced on every machine and in CI. All figures are fabricated and do not
describe any real company.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = PROJECT_ROOT / "app" / "backend"
sys.path.insert(0, str(BACKEND_ROOT))

from app.services.demo_data.excel_writer import write_demo_reports  # noqa: E402
from app.services.demo_data.scenario import DEMO_DATA_NOTICE, build_demo_dataset  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="生成昱辰精密演示报表数据集")
    parser.add_argument(
        "--output",
        type=Path,
        default=PROJECT_ROOT / "demo_reports",
        help="输出目录，默认为项目内的 demo_reports/",
    )
    parser.add_argument(
        "--clean",
        action="store_true",
        help="生成前先删除输出目录中已有的 .xlsx 文件",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    output_dir: Path = args.output.expanduser().resolve()

    if args.clean and output_dir.exists():
        removed = 0
        for path in sorted(output_dir.glob("*.xlsx")):
            path.unlink()
            removed += 1
        print(f"已清理 {removed} 个旧文件：{output_dir}")

    dataset = build_demo_dataset()
    written = write_demo_reports(dataset, output_dir)

    first, last = dataset[0], dataset[-1]
    print(f"已生成 {len(written)} 份月度报表：{output_dir}")
    print(f"覆盖区间：{first.period_key} 至 {last.period_key}")
    print(f"数据声明：{DEMO_DATA_NOTICE}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
