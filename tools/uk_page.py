"""Generate the public Ukrainian page shell. Does not read the private archive."""
from pathlib import Path
docs=Path(__file__).resolve().parents[1]/"docs"
target=docs/"uk"
target.mkdir(exist_ok=True)
html=(docs/"index.html").read_text()
for asset in ["app.js","sync.js","sources.js","style.css"]:
    html=html.replace('"'+asset+'"','"../'+asset+'"')
html=html.replace('src="../sync.js"','src="../sync.js" data-endpoint="https://wayword-sync.diego-amicabile.workers.dev/reviews" data-origin="https://diegoami.github.io"')
html=html.replace('</html>', '<script src="offline.js"></script>\n</html>')
(target/"index.html").write_text(html)
