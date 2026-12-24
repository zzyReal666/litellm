import asyncio
from io import BytesIO
from unittest.mock import MagicMock, patch

from starlette.datastructures import UploadFile

from litellm.proxy import proxy_server
from litellm.proxy.product_license import router as license_router
from litellm.proxy.product_license.types import ProductLicenseInfoResponse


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


def _license_info_response() -> ProductLicenseInfoResponse:
    return ProductLicenseInfoResponse(
        product_name="测试产品",
        product_version="1.0",
        serial_number="SN-1",
        status="正式授权",
        time="",
        create_time="",
        auth_state="authorized",
        machine_code="MC-1",
        device_serial=None,
        user_count=None,
        thread_count=None,
        user_desc=None,
        license_version=None,
        native_available=True,
        license_file="/app/data/product_license.lic",
        message="授权成功",
    )


def test_license_import_grants_premium_without_restart():
    manager = MagicMock()
    manager.is_authorized.return_value = True
    with (
        patch.object(proxy_server, "get_product_license_manager", return_value=manager),
        patch.object(proxy_server, "premium_user", False),
        patch.object(proxy_server, "_license_check", _LicenseCheck(False)),
        patch.object(proxy_server, "proxy_logging_obj", MagicMock()),
    ):
        proxy_server.refresh_premium_user_for_product_license()
        assert proxy_server.premium_user is True


def test_license_import_route_refreshes_premium_flag():
    manager = MagicMock()
    manager.import_license.return_value = MagicMock()
    file = UploadFile(filename="product_license.lic", file=BytesIO(b"license"))
    with (
        patch.object(license_router, "get_product_license_manager", return_value=manager),
        patch.object(license_router, "status_to_response", return_value=_license_info_response()),
        patch("litellm.proxy.proxy_server.refresh_premium_user_for_product_license") as refresh_premium,
    ):
        result = asyncio.run(license_router.import_product_license(file))
        assert result.message == "授权成功"
        refresh_premium.assert_called_once_with()
