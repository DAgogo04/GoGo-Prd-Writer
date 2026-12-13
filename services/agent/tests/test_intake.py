from app.intake import IntakeDecision, parse_intake_decision


def test_intake_decision_rejects_unrelated_message_without_a_brief():
    decision = parse_intake_decision('{"status":"reject","message":"这与当前需求无关"}')

    assert decision == IntakeDecision(status="reject", message="这与当前需求无关", brief={})


def test_intake_decision_rejects_incomplete_acceptance():
    try:
        parse_intake_decision('{"status":"accept","message":"继续","brief":{"problem":"结账"}}')
    except ValueError as error:
        assert "problem, users, and metric" in str(error)
    else:
        raise AssertionError("incomplete accepted brief was not rejected")
