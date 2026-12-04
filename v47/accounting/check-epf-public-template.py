"""Inspect the public EPF Fatwari template; no school data or credentials.
Only allowlisted header labels and cell coordinates leave this process.
No generated workbook, upload, actual submission or certification.
"""
import hashlib
import json
import re
import urllib.request
import urllib.parse
import xlrd

URL = "https://epf.org.np/wp-content/uploads/2025/06/Fatwari-Data-Import-Form-4f1f.xls"
MAX_BYTES = 2 * 1024 * 1024
LABELS = {
    "employees provident fund", "office code", "total amount", "from month",
    "to month", "deposit date", "total fund deducted", "pf deducted from employee",
    "pf contribution by employeer", "pf contribution by employer", "pf no",
    "pf number", "s.n.", "s.no", "sn", "sno", "serial no", "name", "employee name",
    "contributor name", "designation", "total", "officer", "remarks",
    "loan deduction", "loan amount", "year", "month", "amount"
}
NOTES = {
    "office code should be in b6", "total amount should be in b7",
    "from month should be in b8", "to month should be in b9",
    "deposit date should be in b10", "pf no must be in column d"
}

def normalize(value):
    return re.sub(r"\s+", " ", value.strip()).lower().rstrip(":").strip()

def col_name(col):
    result = ""
    while col >= 0:
        result = chr(65 + col % 26) + result
        col = col // 26 - 1
    return result

def main():
    request = urllib.request.Request(URL, headers={"User-Agent": "SMSS-template-compatibility-check/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.geturl() != URL:
            raise RuntimeError("Unexpected public source redirect")
        data = response.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES or data[:8] != bytes.fromhex("d0cf11e0a1b11ae1"):
        raise RuntimeError("Expected bounded BIFF8 compound workbook")
    book = xlrd.open_workbook(file_contents=data, formatting_info=True)
    if book.biff_version != 80 or not 1 <= book.nsheets <= 5:
        raise RuntimeError("Unexpected workbook version or sheet count")
    result = {"source": URL, "sha256": hashlib.sha256(data).hexdigest(),
              "biff_version": book.biff_version, "sheets": [],
              "portal_import_verified": False, "personal_values_printed": False}
    expected_sha = "0199282a571bda5a56d56ad209b05517e2032daac57613830f7857b5e4f4953f"
    if result["sha256"] != expected_sha:
        raise RuntimeError("Official source changed; new review required")
    if book.nsheets != 1:
        raise RuntimeError("Expected one Fatwari sheet")
    template = book.sheet_by_index(0)
    if template.name != "Sheet1" or (template.nrows, template.ncols) != (49, 8):
        raise RuntimeError("Fatwari dimensions changed")
    headers = {0: "sno", 1: "designation", 2: "name", 3: "pf number",
               5: "total fund deducted", 6: "pf deducted from employee",
               7: "pf contribution by employeer"}
    for col, expected in headers.items():
        if template.cell_type(14, col) != xlrd.XL_CELL_TEXT or normalize(template.cell_value(14, col)) != expected:
            raise RuntimeError("Fatwari public header changed at " + col_name(col) + "15")
    # The original spreadsheet is public but contains illustrative data.
    # Report only cell types and digit lengths, never sample values.
    def shape(cell):
        value = cell.value
        info = {"type": cell.ctype}
        if cell.ctype == xlrd.XL_CELL_NUMBER:
            info["integer"] = float(value).is_integer()
            if info["integer"]:
                info["digits"] = len(str(abs(int(value))))
        elif cell.ctype == xlrd.XL_CELL_TEXT:
            info["length"] = len(value)
            info["digits_only"] = value.isdigit()
        return info
    result["header_E15"] = shape(template.cell(14, 4))
    result["metadata_shapes"] = {"B" + str(row+1): shape(template.cell(row, 1)) for row in range(5, 10)}
    result["first_data_row_shapes"] = {col_name(col)+"16": shape(template.cell(15, col)) for col in range(8)}
    found = set()
    for sheet in book.sheets():
        if sheet.nrows > 5000 or sheet.ncols > 128:
            raise RuntimeError("Unexpected template dimensions")
        labels = []
        for row in range(sheet.nrows):
            for col in range(sheet.ncols):
                cell = sheet.cell(row, col)
                if cell.ctype != xlrd.XL_CELL_TEXT:
                    continue
                label = normalize(cell.value)
                if label in LABELS or label in NOTES:
                    found.add(label)
                    labels.append({"cell": col_name(col) + str(row + 1), "label": label})
        positions = {}
        for row in range(5, 10):
            if row < sheet.nrows and sheet.ncols > 1:
                cell = sheet.cell(row, 1)
                positions["B" + str(row + 1)] = {"cell_type": cell.ctype, "xf_index": cell.xf_index}
        result["sheets"].append({"sheet_index": sheet.number,
                                 "known_sheet_name": sheet.name if sheet.name == "Sheet1" else "other",
                                 "rows": sheet.nrows, "columns": sheet.ncols,
                                 "labels": labels, "metadata_cells": positions,
                                 "merged_ranges": sheet.merged_cells})
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if not NOTES.issubset(found):
        raise RuntimeError("Expected explicit template placement notes not all confirmed; review required")
    print("PASS public EPF workbook structure inspection; no portal import certification")

if __name__ == "__main__":
    main()
