"""Agreement kappa and next-phase advice."""

import pytest

from app.i18n import reset_locale, set_locale
from app.kappa import (
    cohen_kappa,
    fleiss_kappa,
    interpret,
    next_phase_advice,
    raw_agreement,
    select_kappa,
)


def test_cohen_kappa_needs_pairs():
    assert cohen_kappa([]) is None


def test_cohen_kappa_single_label_is_perfect():
    assert cohen_kappa([("a", "a"), ("a", "a")]) == 1.0


def test_cohen_kappa_known_value():
    assert cohen_kappa([("a", "a"), ("a", "b"), ("b", "b"), ("a", "a")]) == pytest.approx(0.5)


def test_fleiss_kappa_perfect_agreement():
    assert fleiss_kappa([["a", "a"], ["b", "b"]], 2) == 1.0


def test_fleiss_kappa_full_disagreement():
    assert fleiss_kappa([["a", "b"], ["b", "a"]], 2) == pytest.approx(-1.0)


def test_fleiss_kappa_ignores_rows_with_fewer_raters():
    assert fleiss_kappa([["a", "a"], ["b"]], 2) == 1.0


def test_select_kappa_needs_two_raters():
    assert select_kappa([["a"]], 1) is None


def test_select_kappa_uses_cohen_for_two():
    assert select_kappa([["a", "a"], ["a", "b"]], 2) == pytest.approx(0.0)


def test_raw_agreement_counts_unanimous_items():
    assert raw_agreement([["a", "a"], ["a", "b"]]) == pytest.approx(0.5)


def test_interpret_follows_the_request_locale():
    english = set_locale("en")
    try:
        assert interpret(None) == "Not enough data"
        assert interpret(0.9) == "Excellent agreement"
        assert interpret(0.65) == "Acceptable agreement"
        assert interpret(0.5) == "Moderate agreement"
        assert interpret(0.2) == "Weak agreement"
    finally:
        reset_locale(english)

    persian = set_locale("fa")
    try:
        assert interpret(0.9) == "توافق عالی"
    finally:
        reset_locale(persian)


def test_advice_without_data_stays_on_overlap():
    advice = next_phase_advice(None, 0.6, 10, False, 2)
    assert advice["mode"] == "overlap"


def test_advice_above_threshold_is_single():
    advice = next_phase_advice(0.9, 0.6, 10, False, 2)
    assert advice["mode"] == "single"
    assert advice["percent"] == 100


def test_advice_below_threshold_asks_for_guideline():
    english = set_locale("en")
    try:
        advice = next_phase_advice(0.3, 0.6, 10, False, 2)
    finally:
        reset_locale(english)
    assert advice["mode"] == "overlap"
    assert "guideline" in advice["message"].lower()


def test_advice_below_threshold_with_new_guideline():
    advice = next_phase_advice(0.3, 0.6, 10, True, 2)
    assert advice["mode"] == "overlap"
    assert "0.30" in advice["message"]
