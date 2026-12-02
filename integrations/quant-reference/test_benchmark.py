import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from decimal import Decimal as D

from benchmark import InstrumentMap, Observation, reference


class BenchmarkTests(unittest.TestCase):
    def setUp(self):
        self.cut = datetime(2026,11,1,19,0,tzinfo=timezone.utc)
        self.sec = timedelta(seconds=1)
        self.mapping = InstrumentMap("MCX-DEC","CME-NGZ26","2026-12","2026-12",
                                     self.cut-self.sec*100,self.cut+self.sec*100,
                                     self.cut-self.sec*200,"synthetic-map")
        self.rows = [
            Observation("QUOTE_MID",symbol,self.cut-self.sec,self.cut,self.cut,D(price),
                        unit,0,symbol)
            for symbol,price,unit in [("MCX-DEC","342","INR/MMBtu"),
                                      ("CME-NGZ26","4","USD/MMBtu"),
                                      ("USDINR","85","INR/USD")]
        ]

    def calc(self):
        return reference(self.mapping,self.rows,self.cut,60*self.sec,5*self.sec)

    def test_decimal_parity(self):
        got = self.calc()
        self.assertEqual(got["reference_inr_mmbtu"], D("340"))
        self.assertEqual(got["basis_inr_mmbtu"], D("2"))

    def test_future_receipt_and_revisions(self):
        self.rows.append(replace(self.rows[1],revision=1,price=D("5"),received=self.cut+self.sec))
        self.assertEqual(self.calc()["reference_inr_mmbtu"],D("340"))
        self.rows[-1] = replace(self.rows[-1],received=self.cut)
        self.assertEqual(self.calc()["reference_inr_mmbtu"],D("425"))

    def test_missing_named_contract(self):
        self.rows[1] = replace(self.rows[1],instrument="CONTINUOUS")
        with self.assertRaisesRegex(ValueError,"Missing"):
            self.calc()

    def test_wrong_delivery(self):
        self.mapping = replace(self.mapping,ny_delivery="2027-01")
        with self.assertRaisesRegex(ValueError,"mapping"):
            self.calc()

    def test_ambiguous_revision(self):
        self.rows.append(self.rows[1])
        with self.assertRaisesRegex(ValueError,"Duplicate"):
            self.calc()

    def test_stale_fx(self):
        self.rows[2] = replace(self.rows[2],event=self.cut-self.sec*61)
        with self.assertRaisesRegex(ValueError,"Stale"):
            self.calc()

    def test_skew_even_if_fresh(self):
        self.rows[2] = replace(self.rows[2],event=self.cut-self.sec*8)
        with self.assertRaisesRegex(ValueError,"skew"):
            self.calc()

    def test_reversed_fx_units(self):
        self.rows[2] = replace(self.rows[2],unit="USD/INR")
        with self.assertRaisesRegex(ValueError,"Invalid observation"):
            self.calc()

    def test_naive_clock(self):
        self.rows[2] = replace(self.rows[2],event=self.cut.replace(tzinfo=None))
        with self.assertRaisesRegex(ValueError,"UTC"):
            self.calc()

    def test_expiry_boundary(self):
        self.mapping = replace(self.mapping,end_at=self.cut)
        with self.assertRaisesRegex(ValueError,"mapping"):
            self.calc()


if __name__=="__main__":
    unittest.main()
