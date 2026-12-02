"""Set production-only indexing metadata in the Cloudflare build checkout."""
import os
from pathlib import Path
from urllib.parse import urlsplit

docs = Path(__file__).resolve().parents[1] / "docs"
origin = os.environ["SITE_ORIGIN"].rstrip("/")
url = urlsplit(origin)
if url.scheme != "https" or not url.hostname or url.netloc != url.hostname or url.path or url.query or url.fragment:
    raise ValueError("SITE_ORIGIN must be an HTTPS origin with no path")
if not all(c.isalnum() or c in ".-" for c in url.hostname):
    raise ValueError("Invalid hostname")
home = origin + "/"
index = docs / "index.html"
index.write_text(index.read_text().replace("<!-- production-origin -->", f"""
  <link rel="canonical" href="{home}">
  <meta property="og:url" content="{home}">
  <meta property="og:image" content="{home}assets/file-manager.webp">
"""))
(docs / "sitemap.xml").write_text(f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{home}</loc></url></urlset>\n')
(docs / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {home}sitemap.xml\n")
