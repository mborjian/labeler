"""Agreement kappa and next-phase advice."""

from collections import Counter, defaultdict


def cohen_kappa(pairs):
    """Return Cohen's kappa for two raters over paired labels."""
    total = len(pairs)
    if total == 0:
        return None
    labels = {a for a, _ in pairs} | {b for _, b in pairs}
    if len(labels) < 2:
        return 1.0
    observed = sum(1 for a, b in pairs if a == b) / total
    first, second = Counter(a for a, _ in pairs), Counter(b for _, b in pairs)
    expected = sum((first[label] / total) * (second[label] / total) for label in labels)
    if expected >= 1:
        return 1.0
    return (observed - expected) / (1 - expected)


def fleiss_kappa(rows, raters):
    """Return Fleiss' kappa for more than two raters with equal counts."""
    items = [row for row in rows if len(row) == raters and raters > 1]
    if not items:
        return None
    labels = sorted({label for row in items for label in row})
    if len(labels) < 2:
        return 1.0
    n = len(items)
    agreement = 0.0
    totals = Counter()
    for row in items:
        counts = Counter(row)
        agreement += (sum(value * value for value in counts.values()) - raters) / (raters * (raters - 1))
        totals.update(counts)
    observed = agreement / n
    expected = sum((totals[label] / (n * raters)) ** 2 for label in labels)
    if expected >= 1:
        return 1.0
    return (observed - expected) / (1 - expected)


def select_kappa(per_item, raters):
    """Return the kappa that fits the number of raters in the phase."""
    if raters <= 1:
        return None
    if raters == 2:
        return cohen_kappa([(row[0], row[1]) for row in per_item if len(row) >= 2])
    rows = [row for row in per_item if len(row) == raters]
    return fleiss_kappa(rows, raters)


def raw_agreement(per_item):
    """Return the share of items where every rater agrees."""
    if not per_item:
        return None
    unanimous = sum(1 for row in per_item if len(set(row)) == 1)
    return unanimous / len(per_item)


def interpret(kappa):
    """Describe the agreement level for display."""
    if kappa is None:
        return "بدون دادهٔ کافی"
    if kappa >= 0.8:
        return "توافق عالی"
    if kappa >= 0.6:
        return "توافق قابل قبول"
    if kappa >= 0.4:
        return "توافق متوسط"
    return "توافق ضعیف"


def next_phase_advice(kappa, threshold, remaining, guideline_changed, raters):
    """Return the next-phase mode, its parameters and its message."""
    if kappa is None:
        return {"mode": "overlap", "percent": 10, "label": "دادهٔ کافی نیست",
                "message": "برای محاسبهٔ کاپا حداقل دو برچسب‌زن روی آیتم‌های مشترک لازم است. "
                           "همین فاز را کامل کنید یا فاز هم‌پوشان تازه بسازید."}
    if kappa >= threshold:
        return {"mode": "single", "percent": 100, "label": "فاز تک‌برچسب‌زن",
                "message": f"کاپا {kappa:.2f} از آستانهٔ {threshold:.2f} بالاتر است. "
                           f"برچسب‌زنندگان هم‌عقیده‌اند؛ {remaining} آیتم باقی‌مانده را می‌توان "
                           "به‌صورت تک‌برچسب‌زن تقسیم کرد."}
    if not guideline_changed:
        return {"mode": "overlap", "percent": 10, "label": "اصلاح راهنما لازم است",
                "message": f"کاپا {kappa:.2f} زیر آستانهٔ {threshold:.2f} است. "
                           "پیش از فاز بعد، راهنمای برچسب‌زنی را اصلاح کنید و نسخهٔ تازه بسازید؛ "
                           "سپس درصد دیگری از داده را با هم‌پوشانی برچسب بزنید."}
    return {"mode": "overlap", "percent": 10, "label": "ادامهٔ هم‌پوشانی",
            "message": f"کاپا {kappa:.2f} هنوز زیر آستانهٔ {threshold:.2f} است. "
                       "با راهنمای تازه، فاز هم‌پوشان دیگری اجرا کنید و دوباره کاپا را بسنجید."}
