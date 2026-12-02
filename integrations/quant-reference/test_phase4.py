import json
import math
from pathlib import Path
import unittest
from datetime import datetime, timedelta, timezone

from research_engine import estimate, research_forecast, scenario_loss, score_outcome
from run_parity import run


class GoldenTests(unittest.TestCase):
    def test_forecast(self):
        fixture=json.loads(Path(__file__).with_name("golden.json").read_text())
        for case in fixture["forecast_cases"]:
            with self.subTest(product=case["product"]):
                got=research_forecast(*(case[key] for key in ("product","model","realized","previous","config")))
                self.assertAlmostEqual(got["variance_pct2"],case["variance_pct2"])
                self.assertAlmostEqual(got["bands_pct"]["0.95"][1],case["band95_upper_pct"],places=6)
                self.assertIsNone(got["sizing_lots"])
                self.assertNotIn("high",got)
        stress=fixture["stress_case"].copy()
        self.assertAlmostEqual(stress.pop("loss_inr"), scenario_loss(**stress))

    def test_registry_rejects_unstable_fit(self):
        with self.assertRaisesRegex(ValueError,"INVALID_PARAMETERS"):
            estimate("STUDENT_T_GARCH",2,4,{"omega":.1,"alpha":.2,"beta":.8})

    def test_nonfinite_input(self):
        with self.assertRaisesRegex(ValueError,"INVALID_VARIANCE_INPUT"):
            estimate("EWMA",math.nan,4,{"decay":.94})

    def test_outcomes_are_exact_and_forward(self):
        f = {"product":"MINI","contract_id":"DEC","target_session":"one","forecast_id":"f",
             "as_of":"2026-11-02T00:00:00+00:00","variance_pct2":4,"bands_pct":{"0.95":[-4,4]}}
        o = {"product":"MINI","contract_id":"DEC","target_session":"one","outcome_id":"o",
             "open_at":"2026-11-02T01:00:00+00:00","close_at":"2026-11-02T02:00:00+00:00",
             "available_at":"2026-11-02T03:00:00+00:00","open":100,"close":100}
        self.assertAlmostEqual(score_outcome(f,o)["qlike"],math.log(4))
        with self.assertRaisesRegex(ValueError,"IDENTITY"):
            score_outcome(f,{**o,"contract_id":"JAN"})
        with self.assertRaisesRegex(ValueError,"CLOCK"):
            score_outcome(f,{**o,"available_at":f["as_of"]})

    def setup_parity(self):
        start=datetime(2026,11,2,15,tzinfo=timezone.utc)
        snapshots=[]
        for i in range(3):
            now=(start+timedelta(minutes=i)).isoformat()
            mapping={"mcx_id":"MCX-JAN","ny_id":"NGF27","delivery":"2027-01","ny_delivery":"2027-01",
                     "effective_at":"2026-10-01T00:00:00+00:00","end_at":"2027-01-26T00:00:00+00:00",
                     "published_at":"2026-09-01T00:00:00+00:00","source_version":"case1"}
            rows=[{"kind":"QUOTE_MID","instrument":ins,"event":now,"available":now,"received":now,
                   "price":str(price),"unit":unit,"revision":0,"source_id":str(j)}
                  for j,(ins,price,unit) in enumerate([("NGF27",4+i*.1,"USD/MMBtu"),
                    ("USDINR",85,"INR/USD"),("MCX-JAN",342+i*8,"INR/MMBtu")])]
            snapshots.append({"session":"SYNTH-1","product":"MINI","cutoff":now,"mapping":mapping,"observations":rows})
        return {"mode":"SYNTHETIC","policy":{"version":"case1","max_age_seconds":60,
                "max_skew_seconds":5,"bar_seconds":60},"snapshots":snapshots}

    def test_attribution_distinct_from_prediction(self):
        r=run(self.setup_parity())["snapshots"]
        self.assertEqual(r[0]["basis_inr_mmbtu"],"2.0")
        self.assertNotIn("attribution",r[0])
        self.assertAlmostEqual(r[1]["attribution"]["mcx"],math.log(350/342))
        self.assertAlmostEqual(r[0]["prediction_target"]["next_mcx_log_return"],math.log(350/342))
        self.assertNotIn("prediction_target",r[-1])

    def test_missing_leg_breaks_sequence(self):
        d=self.setup_parity()
        d["snapshots"][1]["observations"].pop(0)
        rows=run(d)["snapshots"]
        self.assertNotIn("prediction_target",rows[0])
        self.assertEqual(rows[1]["status"],"BENCHMARK_UNAVAILABLE")
        self.assertNotIn("attribution",rows[2])

    def test_authorization_manifest_required(self):
        d=self.setup_parity()
        d["mode"]="AUTHORIZED_RESEARCH"
        with self.assertRaisesRegex(ValueError,"UNREVIEWED"):
            run(d)


if __name__=="__main__":
    unittest.main()
