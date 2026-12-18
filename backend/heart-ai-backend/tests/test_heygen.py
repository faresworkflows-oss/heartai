from unittest.mock import Mock

import pytest

from app.core.config import Settings
from app.integrations.third_party.heygen import HeyGenClient


def test_heygen_create_video() -> None:
    client = HeyGenClient(Settings(heygen_api_key="test-key"))
    http_client = Mock()
    response = Mock()
    response.json.return_value = {"data": {"video_id": "video-123"}}
    http_client.post.return_value = response
    client._client = http_client

    result = client.create_video({"video_inputs": []})

    http_client.post.assert_called_once_with(
        "/v2/video/generate",
        json={"video_inputs": []},
    )
    response.raise_for_status.assert_called_once_with()
    assert result == {"data": {"video_id": "video-123"}}


def test_heygen_requires_api_key() -> None:
    client = HeyGenClient(Settings(_env_file=None))

    with pytest.raises(RuntimeError, match="HEYGEN_API_KEY"):
        client.connect()
