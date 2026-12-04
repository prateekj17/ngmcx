"""Write predetermined lifecycle observations and expectations. No engine imports."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PARENTS = {
    "ORB": (6, "TRADE"),
    "MOMENTUM": (6, "CLOSE"),
    "PULLBACK": (8, "STRUCTURAL_STOP"),
    "COMPRESSION": (6, "CLOSE"),
    "REVERSION": (6, "STRUCTURAL_STOP"),
    "REJECTION": (6, "STRUCTURAL_STOP"),
    "OI_VOLUME_ORB": (6, "TRADE"),
    "EIA": (6, "CLOSE"),
}
OUTCOMES = ("TARGET", "STOP", "INVALIDATION", "NO_FILL", "TIME",
            "INCOMPLETE", "ADVERSE_COST", "CONFLICT")

def build():
    inputs, expected = [], []
    for parent, (hold, mode) in PARENTS.items():
        for side in (1, -1):
            for outcome in OUTCOMES:
                case = f"{parent}-{'LONG' if side == 1 else 'SHORT'}-{outcome}"
                # Integer fixture ticks and lot units. All clocks are relative ms.
                # Quotes contain the executable side; displayed size is one lot.
                # Direction is reflected around 100. Entry fills at 100.
                rows = [["entry", 1010, 100, 1, 1]]
                marks = []
                stop_d, invalid_d = (-4, -2) if mode != "STRUCTURAL_STOP" else (-2, -2)
                expiry = 1010 + hold * 300000
                complete, slip = True, 0
                entry, exit_id, exit_price, residual, trigger = "entry", "exit", None, 0, None
                if outcome == "TARGET":
                    rows += [["target", 2000, 100 + side * 4, 2, 1],
                             ["exit", 2010, 100 + side * 4, 3, 1]]
                    exit_price, trigger = 100 + side * 4, "TARGET"
                elif outcome == "STOP":
                    rows += [["stop", 2000, 100 + side * stop_d, 2, 1],
                             ["exit", 2010, 100 + side * stop_d, 3, 1]]
                    exit_price, trigger = 100 + side * stop_d, "STOP"
                elif outcome == "INVALIDATION":
                    if mode == "STRUCTURAL_STOP":
                        rows.append(["stop", 2000, 100 + side * invalid_d, 2, 1])
                    else:
                        marks.append([mode, 2000, 100 + side * invalid_d])
                    rows.append(["exit", 2010, 100 + side * invalid_d, 3, 1])
                    exit_price = 100 + side * invalid_d
                    trigger = "STOP" if mode == "STRUCTURAL_STOP" else "INVALIDATION"
                elif outcome == "NO_FILL":
                    rows = [["too-late", 1041, 100, 1, 1]]
                    entry = exit_id = None
                    trigger = "NO_FILL"
                elif outcome == "TIME":
                    rows.append(["exit", expiry + 10, 100, 2, 1])
                    exit_price, trigger = 100, "TIME"
                elif outcome == "INCOMPLETE":
                    complete, entry, exit_id, trigger = False, None, None, "UNAVAILABLE"
                elif outcome == "ADVERSE_COST":
                    slip = 1
                    rows += [["stop", 2000, 100 + side * stop_d, 2, 1],
                             ["exit", 2010, 100 + side * (stop_d - 2), 3, 1]]
                    exit_price, trigger = 100 + side * (stop_d - 3), "STOP"
                else:
                    rows += [["tie-stop", 2000, 100 + side * stop_d, 2, 1],
                             ["tie-target", 2000, 100 + side * 4, 2, 1]]
                    exit_id, residual, trigger = None, 1, "UNRESOLVED_EXIT"
                entry_price = (100 + side * slip) if entry else None
                net = None if exit_price is None else side * (exit_price - entry_price) * 10 - 3
                inputs.append(dict(id=case, side=side, parent=parent, outcome=outcome,
                                   mode=mode, stop=100+side*stop_d, invalid=100+side*invalid_d,
                                   target=100+side*4, quotes=rows, marks=marks,
                                   hold_ms=hold*300000, complete=complete, slip=slip))
                expected.append(dict(id=case, entry=entry, entry_price=entry_price,
                                     exit=exit_id, exit_price=exit_price, trigger=trigger,
                                     residual=residual, net_fixture_currency=net))
    return inputs, expected

if __name__ == "__main__":
    for name, data in zip(("inputs.json", "expected.json"), build()):
        (ROOT / name).write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
