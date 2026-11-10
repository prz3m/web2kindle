from __future__ import annotations

from pathlib import Path

import pytest

import run


def test_database_file_option_is_independent_of_documents_directory(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    captured: dict[str, object] = {}

    def create_app(**kwargs):
        captured.update(kwargs)
        return object()

    monkeypatch.setattr("server.api.create_app", create_app)
    monkeypatch.setattr(
        run.uvicorn,
        "run",
        lambda app, **kwargs: captured.update(app=app, **kwargs),
    )
    documents_dir = tmp_path / "documents"
    database_file = tmp_path / "database.sqlite3"

    run.main(
        [
            "--documents-dir",
            str(documents_dir),
            "--database-file",
            str(database_file),
        ]
    )

    settings = captured["settings"]
    assert settings.documents_dir == documents_dir
    assert settings.database_file == database_file
    assert settings.simulate_send is False


def test_database_file_defaults_to_documents_derived_location(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    captured: dict[str, object] = {}

    def create_app(**kwargs):
        captured.update(kwargs)
        return object()

    monkeypatch.setattr("server.api.create_app", create_app)
    monkeypatch.setattr(run.uvicorn, "run", lambda _app, **_kwargs: None)

    run.main(["--documents-dir", str(tmp_path / "documents")])

    settings = captured["settings"]
    assert settings.database_file is None
    assert settings.simulate_send is False


@pytest.mark.parametrize(
    ("arguments", "expected_database"),
    [
        (["--simulate-send"], None),
        (["--simulate-send", "--database-file", "selected.sqlite3"], Path("selected.sqlite3")),
    ],
)
def test_simulate_send_option_is_independent_of_database_selection(
    monkeypatch: pytest.MonkeyPatch,
    arguments: list[str],
    expected_database: Path | None,
) -> None:
    captured: dict[str, object] = {}

    def create_app(**kwargs):
        captured.update(kwargs)
        return object()

    monkeypatch.setattr("server.api.create_app", create_app)
    monkeypatch.setattr(run.uvicorn, "run", lambda _app, **_kwargs: None)

    run.main(arguments)

    settings = captured["settings"]
    assert settings.simulate_send is True
    assert settings.database_file == expected_database
