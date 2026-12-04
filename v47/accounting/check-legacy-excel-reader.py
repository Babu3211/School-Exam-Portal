"""Independent BIFF8 compatibility check, using xlrd on generated fixtures only."""
import sys
import xlrd

book = xlrd.open_workbook(sys.argv[1], formatting_info=False)
assert book.biff_version == 80, book.biff_version
assert book.sheet_names() == ["IRD review draft"]
sheet = book.sheet_by_index(0)
assert (sheet.nrows, sheet.ncols) == (201, 4)
assert sheet.row_values(0) == ["PAN", "नाम", "रकम", "TDS"]
for i in range(200):
    values = [str(i+1).zfill(9), "नमुना शिक्षक "+str(i)+" "+"क"*100, 10000+i+0.25, 1000+i+0.5]
    if i == 0:
        values[1] = "=1+1"
    assert sheet.row_values(i+1) == values, i
    assert [sheet.cell_type(i+1,j) for j in range(4)] == [xlrd.XL_CELL_TEXT, xlrd.XL_CELL_TEXT, xlrd.XL_CELL_NUMBER, xlrd.XL_CELL_NUMBER], i
print("PASS independent xlrd BIFF8 compatibility: 200 rows, 800 typed values, Unicode, leading zeros and inert text")

# Independently verify the exact seven-column historical rehearsal file.
historical = xlrd.open_workbook(sys.argv[1]+".historical.xls")
assert historical.biff_version == 80
assert historical.sheet_names() == ["Sheet1"]
hs = historical.sheet_by_index(0)
assert (hs.nrows, hs.ncols) == (201, 7)
assert hs.row_values(0) == ["Pan", "Name", "T Date", "Date Type", "Payment Amount", "TDS Amount", "TDS Type"]
for i in range(200):
    assert hs.row_values(i+1) == [str(i+1).zfill(9), "नमुना शिक्षक "+str(i), "2083.04.30", "BS", 10000+i+0.25, 1000+i+0.5, 33], i
    assert [hs.cell_type(i+1,j) for j in range(7)] == [xlrd.XL_CELL_TEXT]*4 + [xlrd.XL_CELL_NUMBER]*3, i
print("PASS independent xlrd historical IRD: 200 rows, 1400 typed values, seven columns, leading-zero PAN and numeric TDS code; NOT portal certification")

# Independently decode the new numeric-PAN, three-sheet sample export.
owner = xlrd.open_workbook(sys.argv[1]+".owner.xls")
assert owner.biff_version == 80
assert owner.sheet_names() == ["Sheet1", "Sheet2", "Sheet3"]
os = owner.sheet_by_index(0)
assert (os.nrows, os.ncols) == (201, 7)
assert os.row_values(0) == hs.row_values(0)
assert os.row_types(0) == [xlrd.XL_CELL_TEXT]*7 or list(os.row_types(0)) == [xlrd.XL_CELL_TEXT]*7
for i in range(200):
    assert os.row_values(i+1) == [123456000+i, "नमुना शिक्षक "+str(i), "2083.04.30", "BS", 10000+i+0.25, 1000+i+0.5, 33], i
    assert [os.cell_type(i+1,j) for j in range(7)] == [xlrd.XL_CELL_NUMBER]+[xlrd.XL_CELL_TEXT]*3+[xlrd.XL_CELL_NUMBER]*3, i
for empty in owner.sheets()[1:]:
    assert (empty.nrows, empty.ncols) == (0,0), empty.name
print("PASS independent xlrd owner sample IRD: 200 rows, 1400 typed values, numeric PAN, three sheets; NOT portal certification")
