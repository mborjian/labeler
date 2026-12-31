"""Request-scoped translations for API messages."""

from contextvars import ContextVar, Token
from typing import Literal

Locale = Literal["fa", "en"]

_locale: ContextVar[Locale] = ContextVar("locale", default="fa")

MESSAGES: dict[str, dict[Locale, str]] = {
    "auth.invalidCredentials": {
        "fa": "نام کاربری یا گذرواژه درست نیست.",
        "en": "The username or password is incorrect.",
    },
    "users.invalidInput": {
        "fa": "نام کاربری لازم و گذرواژه دست‌کم چهار نویسه است.",
        "en": "A username is required and the password needs at least four characters.",
    },
    "users.shortPassword": {
        "fa": "گذرواژه دست‌کم چهار نویسه است.",
        "en": "The password needs at least four characters.",
    },
    "users.usernameTaken": {
        "fa": "این نام کاربری وجود دارد.",
        "en": "This username already exists.",
    },
    "users.notFound": {"fa": "کاربر پیدا نشد.", "en": "User not found."},
    "profile.nameRequired": {"fa": "نام نمایشی لازم است.", "en": "A display name is required."},
    "profile.wrongPassword": {
        "fa": "گذرواژهٔ کنونی درست نیست.",
        "en": "The current password is incorrect.",
    },
    "project.nameRequired": {"fa": "نام پروژه لازم است.", "en": "A project name is required."},
    "project.labelRequired": {"fa": "دست‌کم یک برچسب تعریف کنید.", "en": "Define at least one label."},
    "project.notFound": {"fa": "پروژه پیدا نشد.", "en": "Project not found."},
    "project.notMember": {"fa": "عضو این پروژه نیستید.", "en": "You are not a member of this project."},
    "dataset.empty": {"fa": "فایل خوانده نشد یا خالی است.", "en": "The file was not read or is empty."},
    "guideline.notFound": {"fa": "راهنما پیدا نشد.", "en": "Guideline not found."},
    "guideline.defaultContent": {
        "fa": "راهنمای برچسب‌زنی هنوز نوشته نشده است.",
        "en": "The labeling guideline is not written yet.",
    },
    "label.nameRequired": {"fa": "نام برچسب لازم است.", "en": "A label name is required."},
    "label.notFound": {"fa": "برچسب پیدا نشد.", "en": "Label not found."},
    "label.inUse": {
        "fa": "این برچسب در داوری‌ها استفاده شده و حذف نمی‌شود.",
        "en": "This label is used by labels already and cannot be deleted.",
    },
    "label.invalid": {"fa": "برچسب معتبر نیست.", "en": "The label is not valid."},
    "phase.notFound": {"fa": "فاز پیدا نشد.", "en": "Phase not found."},
    "phase.notYours": {"fa": "این فاز به شما اختصاص ندارد.", "en": "This phase is not assigned to you."},
    "phase.closed": {"fa": "این فاز بسته شده است.", "en": "This phase is closed."},
    "phase.alreadyClosed": {"fa": "این فاز پیش‌تر بسته شده است.", "en": "This phase is already closed."},
    "phase.hasAnnotations": {
        "fa": "این فاز داوری دارد و حذف نمی‌شود.",
        "en": "This phase has labels and cannot be deleted.",
    },
    "phase.invalidMode": {"fa": "نوع فاز نامعتبر است.", "en": "The phase mode is not valid."},
    "phase.parentNotClosed": {
        "fa": "فاز مبدأ باید بسته شده باشد.",
        "en": "The source phase must be closed.",
    },
    "phase.invalidCondition": {
        "fa": "شرط نیم‌فاز نامعتبر است.",
        "en": "The half-phase condition is not valid.",
    },
    "phase.noMatchingItems": {
        "fa": "آیتمی با این شرط در فاز مبدأ پیدا نشد.",
        "en": "No item in the source phase matches this condition.",
    },
    "phase.annotatorExists": {
        "fa": "این کاربر پیش‌تر در همین فاز است.",
        "en": "This user is already in this phase.",
    },
    "phase.annotatorNotFound": {
        "fa": "این کاربر در این فاز نیست.",
        "en": "This user is not in this phase.",
    },
    "phase.transferTargetInvalid": {
        "fa": "انتقال فقط به برچسب‌زن دیگری از همین فاز ممکن است.",
        "en": "Labels can only be transferred to another annotator of this phase.",
    },
    "phase.annotatorsRequired": {
        "fa": "برای این فاز دست‌کم {count} برچسب‌زن لازم است.",
        "en": "This phase needs at least {count} annotators.",
    },
    "phase.noItems": {
        "fa": "پروژه آیتمی ندارد؛ نخست دیتاست را بارگذاری کنید.",
        "en": "The project has no items; upload the dataset first.",
    },
    "phase.noFreshItems": {
        "fa": "آیتم بدون برچسب برای این فاز نمانده است.",
        "en": "No unlabeled item is left for this phase.",
    },
    "phase.noLabeledItems": {
        "fa": "آیتم برچسب‌خورده‌ای برای بازبینی نیست.",
        "en": "No labeled item is available for review.",
    },
    "phase.reviewLabel": {"fa": "بازبینی {n}", "en": "Review {n}"},
    "assignment.notFound": {"fa": "کار اختصاص یافته پیدا نشد.", "en": "The assigned task was not found."},
    "assignment.finished": {"fa": "کار این فاز تمام شده است.", "en": "The work of this phase is finished."},
    "kappa.noData": {"fa": "بدون دادهٔ کافی", "en": "Not enough data"},
    "kappa.excellent": {"fa": "توافق عالی", "en": "Excellent agreement"},
    "kappa.acceptable": {"fa": "توافق قابل قبول", "en": "Acceptable agreement"},
    "kappa.moderate": {"fa": "توافق متوسط", "en": "Moderate agreement"},
    "kappa.weak": {"fa": "توافق ضعیف", "en": "Weak agreement"},
    "advice.noDataLabel": {"fa": "دادهٔ کافی نیست", "en": "Not enough data"},
    "advice.noDataMessage": {
        "fa": "برای محاسبهٔ کاپا حداقل دو برچسب‌زن روی آیتم‌های مشترک لازم است. همین فاز را کامل کنید یا فاز هم‌پوشان تازه بسازید.",
        "en": "Kappa needs at least two annotators on shared items. Finish this phase or create a new overlapping phase.",
    },
    "advice.singleLabel": {"fa": "فاز تک‌برچسب‌زن", "en": "Single-annotator phase"},
    "advice.singleMessage": {
        "fa": "کاپا {kappa} از آستانهٔ {threshold} بالاتر است. برچسب‌زنندگان هم‌عقیده‌اند؛ {remaining} آیتم باقی‌مانده را می‌توان به‌صورت تک‌برچسب‌زن تقسیم کرد.",
        "en": "Kappa {kappa} is above the threshold {threshold}. The annotators agree; the {remaining} remaining items can be split across single annotators.",
    },
    "advice.guidelineLabel": {"fa": "اصلاح راهنما لازم است", "en": "The guideline needs work"},
    "advice.guidelineMessage": {
        "fa": "کاپا {kappa} زیر آستانهٔ {threshold} است. پیش از فاز بعد، راهنمای برچسب‌زنی را اصلاح کنید و نسخهٔ تازه بسازید؛ سپس درصد دیگری از داده را با هم‌پوشانی برچسب بزنید.",
        "en": "Kappa {kappa} is below the threshold {threshold}. Improve the guideline and save a new version before the next phase, then label another share of the data with overlap.",
    },
    "advice.overlapLabel": {"fa": "ادامهٔ هم‌پوشانی", "en": "Continue with overlap"},
    "advice.overlapMessage": {
        "fa": "کاپا {kappa} هنوز زیر آستانهٔ {threshold} است. با راهنمای تازه، فاز هم‌پوشان دیگری اجرا کنید و دوباره کاپا را بسنجید.",
        "en": "Kappa {kappa} is still below the threshold {threshold}. Run another overlapping phase with the new guideline and measure kappa again.",
    },
}


def locale_from_header(value: str | None) -> Locale:
    """Return fa for a Persian request language and en otherwise."""
    return "fa" if value and value.strip().lower().startswith("fa") else "en"


def set_locale(value: Locale) -> Token[Locale]:
    """Bind the locale to the current request context."""
    return _locale.set(value)


def reset_locale(token: Token[Locale]) -> None:
    """Restore the previous locale."""
    _locale.reset(token)


def t(key: str, **params: object) -> str:
    """Return the message for the bound locale, with the given placeholders."""
    message = MESSAGES[key][_locale.get()]
    return message.format(**params) if params else message
