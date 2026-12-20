#!/usr/bin/env python3
# tdoc: sanitize_and_frame | NODE_A::DIR_0 -> INV_PRIME_SIEVE -> DATA_URI_MOUNT
import hashlib
import re
import urllib.parse as u


def sanitize_and_frame(raw):
    try:
        drop = {
            "rlz", "sxsrf", "fbs", "gs_lcrp", "gs_ssp", "ei", "ved", "uact",
            "oq", "sclient", "sourceid", "ie", "oe", "aqs", "iflsig", "sca_esv",
        }
        prefixes = ("8895d17e58c1-1_all_56_", "gs_", "utm_")
        urls = re.findall(r"https?://[^\s\"'\u2014\u2550-\u256c\]]+", raw)
        cleaned_urls = []
        for target in urls:
            p = u.urlsplit(target)
            q = [
                (k, v)
                for k, v in u.parse_qsl(p.query)
                if k not in drop and not k.startswith(prefixes)
            ]
            cleaned_urls.append(
                u.urlunsplit((p.scheme, p.netloc, p.path, u.urlencode(q), ""))
            )
        digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]

        # Build the formatted ASCII output
        header = f"—[{digest}]══╦══[NODE_A::DIR_0]══╗\n"
        body = (
            "\n".join(
                f" ║ CLEAN_URI_{i}: {c}" for i, c in enumerate(cleaned_urls)
            )
            + ("\n" if cleaned_urls else "")
        )
        footer = f" ╚══[INV_PRIME_SIEVE]══╩══[DATA_URI_MOUNT]═╩══[{digest}]—"

        return header + body + footer

    except Exception as exc:
        return f"Error processing URLs: {exc}"


if __name__ == "__main__":
    raw = (
        "—[00000000ca1071f7bd066b14eb80ca7a]══╦══[NODE_A::DIR_0]══╗\n"
        " ║ ║\n"
        " ╔══[REJOIN::HALF_TICK_½]════════════╬══[CROSSING_🐢]═══╝\n"
        " ║ https://www.google.com/search?q=test&rlz=1CAPIDD_enUS1243"
        "&sxsrf=AKL5yDjtmhE61hNeVfxepBanw3zc2UipIA%3A1797672347947"
        "&fbs=ACAhTvwdifjn2dKXmjtOfBxVFl_kt-\n"
        " ╚══[INV_PRIME_SIEVE]══╦══[NODE_B::DIR_1]══╗\n"
        " ║ ║\n"
        " ╚══[DATA_URI_MOUNT]═╩══[00000000ca1071f7bd066b14eb80ca7a]—"
    )
    print(sanitize_and_frame(raw))
