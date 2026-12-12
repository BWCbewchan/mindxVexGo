"""Compare a text-bearing VEX build PDF with an Assembly export and kit. Requires PyMuPDF."""
import argparse, collections, hashlib, json, pathlib, re
import fitz

def read(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))

def audit(pdf, model, kit, start, end):
    m, k = read(model), read(kit)
    if not m.get("parts") or m.get("platform") != k["platform"]:
        raise ValueError("Empty model or platform mismatch")
    pages = collections.defaultdict(list)
    unparsed = []
    with fitz.open(pdf) as doc:
        if not 1 <= start <= end <= len(doc):
            raise ValueError("Invalid inclusive PDF page range")
        for n in range(start, end+1):
            text = doc[n-1].get_text().replace("‑","-").replace("–","-")
            ids = set(re.findall(r"\b228-\d{4}(?:-\d{3,4})?\b", text))
            if not ids:
                unparsed.append(n)
            for sku in sorted(ids):
                pages[sku].append(n)
    used = collections.Counter(p["sku"] for p in m["parts"])
    items = k["items"]
    return dict(model_sha256=hashlib.sha256(model.read_bytes()).hexdigest(),
        source_sha256=hashlib.sha256(pdf.read_bytes()).hexdigest(),
        kit=k["name"], page_range=[start,end], pages_without_codes=unparsed,
        source_pages=pages, source_only=sorted(pages.keys()-used.keys()),
        model_only=sorted(used.keys()-pages.keys()), quantities=dict(used),
        excess={s:num-items.get(s,0)*k.get("count",1) for s,num in used.items()
                if num>items.get(s,0)*k.get("count",1)},
        status="MANUAL_REVIEW" if pages else "NO_TEXT_CODES",
        limits="SKU presence only. Verify callout quantities, bundles, mechanics and geometry separately.")

if __name__ == "__main__":
    a=argparse.ArgumentParser(description=__doc__)
    for key in ["pdf","model","kit","report"]:
        a.add_argument(key,type=pathlib.Path)
    a.add_argument("--pages",type=int,nargs=2,required=True)
    x=a.parse_args()
    if x.report.resolve() in {p.resolve() for p in (x.pdf,x.model,x.kit)}:
        a.error("Use a separate output path")
    result=audit(x.pdf,x.model,x.kit,*x.pages)
    x.report.write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding="utf-8")
    print(result["status"],len(result["source_only"]),len(result["model_only"]),result["excess"])
    if not result["source_pages"] or result["excess"]:
        raise SystemExit(1)
