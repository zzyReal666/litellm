from unittest.mock import MagicMock, patch

from litellm.proxy import proxy_server


class _LicenseCheck:
    def __init__(self, premium: bool):
        self._premium = premium

    def is_premium(self) -> bool:
        return self._premium


def test_enterprise_license_grants_premium():
    assert proxy_server._product_license_grants_premium(_LicenseCheck(True)) is True


def test_authorized_product_license_grants_premium():
    manager = MagicMock()
    manager.is_authorized.return_value = True
    with patch.object(proxy_server, "get_product_license_manager", return_value=manager):
        assert proxy_server._product_license_grants_premium(_LicenseCheck(False)) is True


def test_unauthorized_product_license_keeps_premium_off():
    manager = MagicMock()
    manager.is_authorized.return_value = False
    with patch.object(proxy_server, "get_product_license_manager", return_value=manager):
        assert proxy_server._product_license_grants_premium(_LicenseCheck(False)) is False


def test_license_backend_failure_keeps_proxy_bootable():
    with patch.object(proxy_server, "get_product_license_manager", side_effect=RuntimeError("missing native lib")):
        assert proxy_server._product_license_grants_premium(_LicenseCheck(False)) is False
