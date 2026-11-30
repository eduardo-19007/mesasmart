"""Input contracts shared by training and portable inference."""
import unittest
from train import normalize_row


class TrainingInputTests(unittest.TestCase):
    def row(self):
        return dict(created_at='2026-01-01T12:00:00Z', baseline_minutes=10,
                    quantity=2, actual_minutes=14)

    def test_timezone_offsets_represent_same_instant(self):
        a = self.row()
        b = self.row()
        b['created_at'] = '2026-01-01T07:00:00-05:00'
        self.assertEqual(normalize_row(a)['_time'], normalize_row(b)['_time'])

    def test_naive_timestamp_is_rejected(self):
        row = self.row()
        row['created_at'] = '2026-01-01T12:00:00'
        with self.assertRaises(ValueError):
            normalize_row(row)

    def test_invalid_numeric_inputs_are_rejected(self):
        for field, value in [('quantity', 1.5), ('quantity', 2**53),
                             ('quantity', 0), ('baseline_minutes', -1),
                             ('actual_minutes', float('nan')),
                             ('baseline_minutes', float('inf'))]:
            with self.subTest(field=field, value=value):
                row = self.row()
                row[field] = value
                with self.assertRaises(ValueError):
                    normalize_row(row)


if __name__ == '__main__':
    unittest.main()
