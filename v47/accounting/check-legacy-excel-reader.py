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
