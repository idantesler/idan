#!/usr/bin/env python3
"""
LinkedIn morning scanner — finds posts by people looking to hire a graphic/brand/marketing designer.
Runs via GitHub Actions every morning and sends an email digest.
"""

import os
import json
import smtplib
import traceback
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime


# Search queries: each is one LinkedIn keyword search.
# We combine hiring-intent words with design role words for precision.
DEFAULT_SEARCH_QUERIES = [
    "hiring graphic designer",
    "looking for graphic designer",
    "looking for brand designer",
    "hiring brand designer",
    "hiring marketing designer",
    "looking for marketing designer",
    "graphic designer wanted",
    "מעצב גרפי דרוש",
    "מחפשים מעצב גרפי",
]


def deep_find_texts(obj, depth=0, max_depth=8):
    """Recursively collect all non-trivial strings from a nested structure."""
    if depth > max_depth:
        return []
    results = []
    if isinstance(obj, str):
        if len(obj) > 25 and not obj.startswith("urn:li:"):
            results.append(obj)
    elif isinstance(obj, dict):
        skip_keys = {"trackingId", "entityUrn", "dashEntityUrn", "objectUrn",
                     "trackingData", "visibilityType", "systemUpdate"}
        for k, v in obj.items():
            if k not in skip_keys:
                results.extend(deep_find_texts(v, depth + 1, max_depth))
    elif isinstance(obj, list):
        for item in obj[:10]:
            results.extend(deep_find_texts(item, depth + 1, max_depth))
    return results


def find_urls(obj, depth=0, max_depth=8):
    """Find LinkedIn post URLs in a nested structure."""
    if depth > max_depth:
        return []
    results = []
    if isinstance(obj, str) and "linkedin.com" in obj and ("posts" in obj or "feed" in obj or "activity" in obj):
        results.append(obj)
    elif isinstance(obj, dict):
        for v in obj.values():
            results.extend(find_urls(v, depth + 1, max_depth))
    elif isinstance(obj, list):
        for item in obj[:10]:
            results.extend(find_urls(item, depth + 1, max_depth))
    return results


def search_posts(api, query, limit=12):
    """Search LinkedIn for posts matching a query string."""
    posts = []
    try:
        response = api._fetch(
            "/search/blended",
            params={
                "keywords": query,
                "origin": "GLOBAL_SEARCH_HEADER",
                "q": "blended",
                "filters": "List(resultType->CONTENT)",
                "count": limit,
                "start": 0,
            },
        )

        if os.environ.get("DEBUG"):
            print(f"[DEBUG] raw keys: {list(response.keys()) if isinstance(response, dict) else type(response)}")

        top_elements = response.get("elements", []) if isinstance(response, dict) else []

        for top in top_elements:
            sub_elements = top.get("elements", [top]) if isinstance(top, dict) else [top]
            for element in sub_elements:
                if not isinstance(element, dict):
                    continue

                texts = deep_find_texts(element)
                if not texts:
                    continue

                # Longest meaningful text = post body
                body = max(texts, key=len)

                # Shortest plausible text that isn't the body = likely author name
                name_candidates = [t for t in texts if 5 < len(t) < 80 and t != body]
                author = name_candidates[0] if name_candidates else "Unknown"

                urls = find_urls(element)
                url = urls[0] if urls else ""

                posts.append({
                    "query": query,
                    "author": author[:100],
                    "text": body[:700] + ("..." if len(body) > 700 else ""),
                    "url": url,
                })

    except Exception as e:
        print(f"[!] Error for query '{query}': {e}")
        if os.environ.get("DEBUG"):
            traceback.print_exc()

    return posts


def build_html_email(results_by_query, date_str):
    total = sum(len(v) for v in results_by_query.values())

    html = f"""<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8">
<style>
  body   {{ font-family: Arial, sans-serif; max-width: 680px; margin: 0 auto;
            padding: 20px; background: #f0f2f5; direction: rtl; }}
  .hdr   {{ background: #0077b5; color: #fff; padding: 20px 24px;
            border-radius: 10px; margin-bottom: 18px; }}
  .hdr h1 {{ margin: 0; font-size: 20px; }}
  .hdr p  {{ margin: 4px 0 0; opacity: .85; font-size: 13px; }}
  .summary {{ background: #e1f0fa; padding: 10px 16px; border-radius: 7px;
              margin-bottom: 18px; font-size: 14px; color: #333; }}
  .section {{ background: #fff; border-radius: 8px; padding: 16px 18px;
              margin-bottom: 14px; box-shadow: 0 1px 4px rgba(0,0,0,.08); }}
  .q-title {{ color: #0077b5; font-size: 15px; font-weight: bold;
              border-bottom: 2px solid #e8e8e8; padding-bottom: 8px; margin-bottom: 12px; }}
  .post  {{ background: #f7f9fb; border-radius: 6px; padding: 12px 14px;
            margin-bottom: 10px; border-right: 4px solid #0077b5; }}
  .author {{ font-weight: bold; color: #222; margin-bottom: 6px; font-size: 14px; }}
  .text  {{ color: #444; line-height: 1.6; font-size: 13px; white-space: pre-line; }}
  .link  {{ margin-top: 8px; }}
  .link a {{ color: #0077b5; font-size: 13px; text-decoration: none; }}
  .empty {{ color: #aaa; font-style: italic; font-size: 13px; }}
</style>
</head>
<body>
  <div class="hdr">
    <h1>🔍 לינקדאין — חיפוש בוקר</h1>
    <p>{date_str} &nbsp;|&nbsp; נמצאו {total} פוסטים</p>
  </div>
  <div class="summary">
    🎯 מחפש פרסומי גיוס של מעצב גרפי / בראנד / מרקטינג
    &nbsp;·&nbsp; {len(results_by_query)} שאילתות &nbsp;·&nbsp; <strong>{total} תוצאות</strong>
  </div>
"""

    for query, posts in results_by_query.items():
        html += f'<div class="section">'
        html += f'<div class="q-title">🔑 &quot;{query}&quot; &nbsp;({len(posts)})</div>'
        if not posts:
            html += '<p class="empty">לא נמצאו פוסטים</p>'
        else:
            for p in posts:
                link = f'<div class="link"><a href="{p["url"]}">🔗 צפה בפוסט</a></div>' if p.get("url") else ""
                html += f"""
    <div class="post">
      <div class="author">👤 {p['author']}</div>
      <div class="text">{p['text']}</div>
      {link}
    </div>"""
        html += '</div>'

    html += "</body></html>"
    return html


def send_email(recipient, subject, html_body, gmail_user, gmail_password):
    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"LinkedIn Scanner <{gmail_user}>"
    msg["To"] = recipient
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
        server.login(gmail_user, gmail_password)
        server.sendmail(gmail_user, recipient, msg.as_string())


def main():
    from linkedin_api import Linkedin

    linkedin_email    = os.environ["LINKEDIN_EMAIL"]
    linkedin_password = os.environ["LINKEDIN_PASSWORD"]
    recipient         = os.environ["RECIPIENT_EMAIL"]
    gmail_user        = os.environ.get("GMAIL_USER", recipient)
    gmail_password    = os.environ["GMAIL_APP_PASSWORD"]

    # Allow overriding queries via secret (comma-separated)
    custom = os.environ.get("SEARCH_QUERIES", "")
    queries = [q.strip() for q in custom.split(",") if q.strip()] or DEFAULT_SEARCH_QUERIES

    print(f"🔗 Connecting to LinkedIn as {linkedin_email}...")
    api = Linkedin(linkedin_email, linkedin_password, authenticate=True)

    results = {}
    for query in queries:
        print(f"  🔍 {query}")
        posts = search_posts(api, query)
        results[query] = posts
        print(f"     → {len(posts)} posts")

    date_str = datetime.now().strftime("%d/%m/%Y")
    html    = build_html_email(results, date_str)
    subject = f"🔍 LinkedIn Scan — {date_str}"

    print(f"📧 Sending to {recipient}...")
    send_email(recipient, subject, html, gmail_user, gmail_password)
    print("✅ Done!")


if __name__ == "__main__":
    main()
