"""Daily pipeline runner: executes Stage 1 (News), Stage 2 (Tenders/Challenges),
Stage 3 (Records/Parliament), and Stage 4 (Dedup, Filter, Weekly Check & Export).
"""

from __future__ import annotations

import run_stage1
import run_stage2
import run_stage3
import run_stage4
import run_stage6_watch


def main() -> None:
    run_stage1.main()
    run_stage2.main()
    run_stage3.main()
    run_stage4.main()
    run_stage6_watch.main()


if __name__ == "__main__":
    main()
