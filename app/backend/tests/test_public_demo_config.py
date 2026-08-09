import os
import unittest
from unittest.mock import patch

from app.core.config import (
    DEMO_LOGIN_PASSWORD,
    DEMO_LOGIN_USERNAME,
    Settings,
    _env_bool,
    validate_settings,
)


class PublicDemoConfigTest(unittest.TestCase):
    def production_settings(self, *, allow: bool) -> Settings:
        return Settings(
            app_env="production",
            login_username=DEMO_LOGIN_USERNAME,
            login_password=DEMO_LOGIN_PASSWORD,
            allow_demo_credentials_in_production=allow,
        )

    def test_production_rejects_demo_credentials_by_default(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "不允许使用示例登录凭据"):
            validate_settings(self.production_settings(allow=False))

    def test_explicit_production_opt_in_allows_demo_credentials(self) -> None:
        candidate = self.production_settings(allow=True)
        self.assertIs(validate_settings(candidate), candidate)

    def test_non_demo_production_credentials_do_not_require_opt_in(self) -> None:
        candidate = Settings(
            app_env="production",
            login_username="owner",
            login_password="private-production-password",
            allow_demo_credentials_in_production=False,
        )
        self.assertIs(validate_settings(candidate), candidate)

    def test_boolean_environment_parser_fails_closed(self) -> None:
        cases = [
            ("true", True),
            ("1", True),
            ("yes", True),
            ("on", True),
            ("false", False),
            ("unexpected", False),
        ]
        for raw, expected in cases:
            with self.subTest(raw=raw), patch.dict(os.environ, {"APP_TEST_BOOLEAN": raw}):
                self.assertEqual(_env_bool("APP_TEST_BOOLEAN"), expected)


if __name__ == "__main__":
    unittest.main()
