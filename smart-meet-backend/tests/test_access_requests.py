from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings
from tests.conftest import make_auth_header


def test_host_approval_access_request_approve_and_reject_flow(
    client: TestClient,
    test_settings: Settings,
) -> None:
    host_h = make_auth_header(
        test_settings,
        user_id="host-1",
        display_name="Host Manager",
        organizations=[{"id": "org-req", "role": "manager"}],
    )
    emp1_h = make_auth_header(
        test_settings,
        user_id="emp-1",
        display_name="Employee One",
        organizations=[{"id": "org-req", "role": "employee"}],
    )
    emp2_h = make_auth_header(
        test_settings,
        user_id="emp-2",
        display_name="Employee Two",
        organizations=[{"id": "org-req", "role": "employee"}],
    )

    room = client.post(
        "/organizations/org-req/meet/rooms",
        headers=host_h,
        json={"title": "Lobby Meeting", "securityLevel": "host_approval"},
    ).json()

    # Unapproved employee cannot get a LiveKit token first
    assert (
        client.post(
            f"/organizations/org-req/meet/rooms/{room['id']}/token",
            headers=emp1_h,
        ).status_code
        == 403
    )

    # Employee 1 and 2 submit access requests
    req1 = client.post(
        f"/organizations/org-req/meet/rooms/{room['id']}/access-requests",
        headers=emp1_h,
        json={"reason": "Besoin de présenter le sprint"},
    )
    assert req1.status_code == 201
    req1_data = req1.json()
    assert req1_data["status"] == "pending"
    assert req1_data["requesterRole"] == "employee"

    req2_data = client.post(
        f"/organizations/org-req/meet/rooms/{room['id']}/access-requests",
        headers=emp2_h,
    ).json()

    # Non-host employee cannot list or approve access requests
    assert (
        client.get(
            f"/organizations/org-req/meet/rooms/{room['id']}/access-requests",
            headers=emp1_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/organizations/org-req/meet/rooms/{room['id']}/access-requests/{req1_data['id']}",
            headers=emp1_h,
            json={"decision": "approved"},
        ).status_code
        == 403
    )

    # Host lists pending requests
    pending_list = client.get(
        f"/organizations/org-req/meet/rooms/{room['id']}/access-requests",
        headers=host_h,
    )
    assert pending_list.status_code == 200
    assert len(pending_list.json()) == 2

    # Host approves emp-1 and rejects emp-2
    approved = client.post(
        f"/organizations/org-req/meet/rooms/{room['id']}/access-requests/{req1_data['id']}",
        headers=host_h,
        json={"decision": "approved"},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"

    rejected = client.post(
        f"/organizations/org-req/meet/rooms/{room['id']}/access-requests/{req2_data['id']}",
        headers=host_h,
        json={"decision": "rejected"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"

    # Emp-1 now gets token, Emp-2 stays blocked and cannot re-request after rejection
    assert (
        client.post(
            f"/organizations/org-req/meet/rooms/{room['id']}/token",
            headers=emp1_h,
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/organizations/org-req/meet/rooms/{room['id']}/token",
            headers=emp2_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/organizations/org-req/meet/rooms/{room['id']}/access-requests",
            headers=emp2_h,
        ).status_code
        == 403
    )
