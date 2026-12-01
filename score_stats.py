"""Validation for manually recorded assessment results."""
import math
import re
from datetime import date


def clean_score(data):
    if not isinstance(data, dict):
        raise ValueError("Enter a valid test result.")

    def label(value, field):
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= 120:
            raise ValueError(f"Enter {field} (up to 120 characters).")
        return " ".join(value.split())

    def marks(row):
        earned, total = row.get("earned"), row.get("total")
        if not all(type(n) in (int, float) and 0 <= n <= 100000 and math.isfinite(n)
                   for n in (earned, total)) or not 0 <= earned <= total or total == 0:
            raise ValueError("Marks must be between zero and the maximum. The maximum must be positive.")
        return {"earned": earned, "total": total}

    when = data.get("date")
    if not isinstance(when, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", when):
        raise ValueError("Enter a valid test date.")
    date.fromisoformat(when)
    topics = data.get("topics", [])
    if not isinstance(topics, list) or len(topics) > 30:
        raise ValueError("Enter up to 30 topics per test.")
    breakdown = []
    seen = set()
    for row in topics:
        if not isinstance(row, dict):
            raise ValueError("Enter valid topic marks.")
        name = label(row.get("name"), "a topic name")
        if name.casefold() in seen:
            raise ValueError("Enter each topic once per test.")
        seen.add(name.casefold())
        breakdown.append({"name": name, **marks(row)})
    questions = data.get("questions", [])
    if not isinstance(questions, list) or len(questions) > 150:
        raise ValueError("Enter up to 150 questions per test.")
    question_marks = []
    seen.clear()
    for row in questions:
        if not isinstance(row, dict):
            raise ValueError("Enter valid question marks.")
        number = label(row.get("number"), "a question number")
        if number.casefold() in seen:
            raise ValueError("Use a different number for each question or question part.")
        seen.add(number.casefold())
        question_marks.append({"number": number,
                               "subtopic": label(row.get("subtopic"), "a subtopic"),
                               **marks(row)})
    if breakdown and question_marks:
        raise ValueError("Enter either topic totals or individual question marks for a test.")
    grade = data.get("grade", "")
    if not isinstance(grade, str) or len(grade.strip()) > 20:
        raise ValueError("Enter a grade of up to 20 characters.")
    score = marks(data)
    rows = question_marks or breakdown
    label_plural = "Question" if question_marks else "Topic"
    for key in ("earned", "total"):
        if sum(row[key] for row in rows) > score[key] + 1e-8:
            raise ValueError(f"{label_plural} marks cannot add up to more than the test marks.")
    if sum(row["total"] - row["earned"] for row in rows) > score["total"] - score["earned"] + 1e-8:
        raise ValueError(f"{label_plural} marks lost cannot exceed the marks lost on the test.")
    return {"subject": label(data.get("subject"), "a subject"),
            "title": label(data.get("title"), "a test name"),
            "date": when, "grade": grade.strip(), "topics": breakdown,
            "questions": question_marks, **score}
