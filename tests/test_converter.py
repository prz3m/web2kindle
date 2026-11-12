import zipfile
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch
from xml.etree import ElementTree

from PIL import Image

import web2kindle.capture as converter_module
from web2kindle.capture import Converter, KindleSoup

CONTAINER_NAMESPACE = "urn:oasis:names:tc:opendocument:xmlns:container"
DC_NAMESPACE = "http://purl.org/dc/elements/1.1/"
EPUB_NAMESPACE = "http://www.idpf.org/2007/ops"
OPF_NAMESPACE = "http://www.idpf.org/2007/opf"
XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml"


def test_normalizes_an_image_when_url_suffix_disagrees_with_bytes(tmp_path: Path) -> None:
    misleading_path = tmp_path / "illustration.jpg"
    Image.new("RGBA", (2, 3), color=(255, 0, 0, 128)).save(
        misleading_path,
        format="PNG",
    )

    normalized_path = KindleSoup._resize_image(misleading_path)

    assert normalized_path.suffix == ".png"
    assert not misleading_path.exists()
    with Image.open(normalized_path) as normalized_image:
        assert normalized_image.format == "PNG"
        assert normalized_image.size == (2, 3)
    assert Converter._image_media_type(normalized_path) == "image/png"


class FakeFailingResponse:
    def raise_for_status(self) -> None:
        raise converter_module.httpx2.HTTPStatusError(
            "Not Found", request=None, response=None
        )

    def iter_bytes(self, chunk_size: int):
        yield b"partial"


def make_soup(tmp_path: Path) -> KindleSoup:
    img_directory = tmp_path / "images"
    img_directory.mkdir()
    return KindleSoup(
        readability_document="",
        source_url="https://example.com/article",
        img_directory=tmp_path / "images",
        title="Article",
    )


def test_downloads_an_image_to_the_expected_path(tmp_path: Path) -> None:
    image_bytes = b"fake image bytes"
    response_headers = {"Content-Type": "image/png"}

    class FakeResponse:
        headers = response_headers

        def raise_for_status(self) -> None:
            return None

        def iter_bytes(self, chunk_size: int):
            assert chunk_size == 64 * 1024
            yield image_bytes

    @contextmanager
    def fake_stream(method: str, url: str, **kwargs):
        assert method == "GET"
        assert url == "https://example.com/image.png"
        assert kwargs == {
            "headers": converter_module.HEADERS,
            "timeout": converter_module.REQUEST_TIMEOUT_SECONDS,
        }
        yield FakeResponse()

    with patch.object(converter_module.httpx2, "stream", fake_stream):
        soup = make_soup(tmp_path)
        local_path = soup._download_image("https://example.com/image.png")

    assert local_path == tmp_path / "images" / "99a19c215d3d-image.png"
    assert local_path.read_bytes() == image_bytes


def test_removes_a_partial_file_when_the_image_download_fails(tmp_path: Path) -> None:
    documents_dir = tmp_path / "documents"

    @contextmanager
    def fake_stream(method: str, url: str, **kwargs):
        assert method == "GET"
        yield FakeFailingResponse()

    with patch.object(converter_module.httpx2, "stream", fake_stream):
        soup = make_soup(tmp_path)
        local_path = soup._download_image("https://example.com/image.png")

    assert local_path is None
    assert not (tmp_path / "images" / "99a19c215d3d-image.png").exists()


def test_packages_article_metadata_and_referenced_images(tmp_path: Path) -> None:
    documents_dir = tmp_path / "documents"
    with patch.object(converter_module, "DOCUMENTS_DIR", documents_dir):
        converter = Converter(
            document="",
            url="https://example.com/articles/a-spike?tracking=ignored",
        )
        converter._prepare_directories()

        image_path = converter.img_directory / "illustration.png"
        Image.new("RGB", (2, 3), color="red").save(image_path)
        image_content = image_path.read_bytes()
        archive_image_path = image_path.relative_to(documents_dir).as_posix()
        converter.html_path.write_text(
            (
                '<html lang="pl"><head><title>w2k Próba</title></head>'
                f'<body><p>Treść</p><img src="{archive_image_path}" '
                'alt="Illustration"></body></html>'
            ),
            encoding="utf-8",
        )

        converter.convert_to_epub()

        with zipfile.ZipFile(converter.epub_path) as archive:
            mimetype_entry = archive.infolist()[0]
            assert mimetype_entry.filename == "mimetype"
            assert mimetype_entry.compress_type == zipfile.ZIP_STORED
            assert mimetype_entry.extra == b""
            assert archive.read("mimetype") == b"application/epub+zip"
            assert set(archive.namelist()) == {
                "mimetype",
                "META-INF/container.xml",
                "EPUB/package.opf",
                "EPUB/nav.xhtml",
                "EPUB/article.xhtml",
                f"EPUB/{archive_image_path}",
            }
            assert archive.read(f"EPUB/{archive_image_path}") == image_content

            container = ElementTree.fromstring(archive.read("META-INF/container.xml"))
            rootfile = container.find(f".//{{{CONTAINER_NAMESPACE}}}rootfile")
            assert rootfile is not None
            assert rootfile.get("full-path") == "EPUB/package.opf"
            assert rootfile.get("media-type") == "application/oebps-package+xml"

            package = ElementTree.fromstring(archive.read("EPUB/package.opf"))
            assert package.get("version") == "3.0"
            assert package.findtext(f".//{{{DC_NAMESPACE}}}title") == "w2k Próba"
            assert package.findtext(f".//{{{DC_NAMESPACE}}}language") == "pl"
            assert (
                package.findtext(f".//{{{DC_NAMESPACE}}}source")
                == "https://example.com/articles/a-spike"
            )

            manifest_items = {
                item.get("href"): item
                for item in package.findall(
                    f".//{{{OPF_NAMESPACE}}}manifest/"
                    f"{{{OPF_NAMESPACE}}}item"
                )
            }
            assert manifest_items["nav.xhtml"].get("properties") == "nav"
            assert manifest_items[archive_image_path].get("media-type") == "image/png"
            spine_item = package.find(
                f".//{{{OPF_NAMESPACE}}}spine/" f"{{{OPF_NAMESPACE}}}itemref"
            )
            assert spine_item is not None
            assert spine_item.get("idref") == "article"

            navigation = ElementTree.fromstring(archive.read("EPUB/nav.xhtml"))
            toc = navigation.find(
                f".//{{{XHTML_NAMESPACE}}}nav"
                f"[@{{{EPUB_NAMESPACE}}}type='toc']"
            )
            assert toc is not None
            article_link = navigation.find(f".//{{{XHTML_NAMESPACE}}}a")
            assert article_link is not None
            assert article_link.get("href") == "article.xhtml"
            assert article_link.text == "w2k Próba"

            article = ElementTree.fromstring(archive.read("EPUB/article.xhtml"))
            assert article.tag == f"{{{XHTML_NAMESPACE}}}html"
            assert article.get("lang") == "pl"
            paragraph = article.find(f".//{{{XHTML_NAMESPACE}}}p")
            assert paragraph is not None
            assert paragraph.text == "Treść"
            article_image = article.find(f".//{{{XHTML_NAMESPACE}}}img")
            assert article_image is not None
            assert article_image.get("src") == archive_image_path
