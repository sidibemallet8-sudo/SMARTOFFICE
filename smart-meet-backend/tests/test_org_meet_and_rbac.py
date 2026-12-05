from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.config import Settings
from tests.conftest import make_auth_header


def test_role_and_security_level_enforcement(
    client: TestClient,
    test_settings: Settings,
) -> None:
    director_h = make_auth_header(
        test_settings,
        user_id="u-dir",
        display_name="Director",
        organizations=[{"id": "org-1", "role": "director", "departmentId": "exec"}],
    )
    mgr_tech_h = make_auth_header(
        test_settings,
        user_id="u-mgr-tech",
        display_name="Tech Manager",
        organizations=[{"id": "org-1", "role": "manager", "departmentId": "tech"}],
    )
    emp_tech_h = make_auth_header(
        test_settings,
        user_id="u-emp-tech",
        display_name="Tech Employee",
        organizations=[{"id": "org-1", "role": "employee", "departmentId": "tech"}],
    )
    emp_sales_h = make_auth_header(
        test_settings,
        user_id="u-emp-sales",
        display_name="Sales Employee",
        organizations=[{"id": "org-1", "role": "employee", "departmentId": "sales"}],
    )
    ext_h = make_auth_header(
        test_settings,
        user_id="u-ext",
        display_name="External Guest",
        organizations=[{"id": "org-1", "role": "external"}],
    )

    # External user cannot create org rooms
    assert (
        client.post(
            "/organizations/org-1/meet/rooms",
            headers=ext_h,
            json={"title": "Forbidden"},
        ).status_code
        == 403
    )

    # Employee cannot create directors_only room
    assert (
        client.post(
            "/organizations/org-1/meet/rooms",
            headers=emp_tech_h,
            json={"title": "Board", "securityLevel": "directors_only"},
        ).status_code
        == 403
    )

    # Director creates directors_only room
    dir_room = client.post(
        "/organizations/org-1/meet/rooms",
        headers=director_h,
        json={"title": "Comité de Direction", "securityLevel": "directors_only"},
    ).json()

    assert (
        client.post(
            f"/organizations/org-1/meet/rooms/{dir_room['id']}/token",
            headers=mgr_tech_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/organizations/org-1/meet/rooms/{dir_room['id']}/token",
            headers=director_h,
        ).status_code
        == 200
    )

    # Tech manager creates department_only room
    dept_room = client.post(
        "/organizations/org-1/meet/rooms",
        headers=mgr_tech_h,
        json={"title": "Daily Tech", "securityLevel": "department_only"},
    ).json()
    assert dept_room["departmentId"] == "tech"

    assert (
        client.post(
            f"/organizations/org-1/meet/rooms/{dept_room['id']}/token",
            headers=emp_tech_h,
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/organizations/org-1/meet/rooms/{dept_room['id']}/token",
            headers=emp_sales_h,
        ).status_code
        == 403
    )

    # Private invite enforces invitedMemberIds strictly
    priv_room = client.post(
        "/organizations/org-1/meet/rooms",
        headers=mgr_tech_h,
        json={
            "title": "1-on-1",
            "securityLevel": "private_invite",
            "invitedMemberIds": ["u-emp-tech"],
        },
    ).json()
    assert (
        client.post(
            f"/organizations/org-1/meet/rooms/{priv_room['id']}/token",
            headers=emp_sales_h,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/organizations/org-1/meet/rooms/{priv_room['id']}/token",
            headers=emp_tech_h,
        ).status_code
        == 200
    )
