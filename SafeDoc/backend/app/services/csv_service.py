import io
import pandas as pd
from typing import Dict, Any, List, Tuple
from fastapi import HTTPException, status

class CSVService:
    @staticmethod
    def detect_encoding(content: bytes) -> str:
        """
        Attempts to detect text encoding (UTF-8, UTF-8-BOM, or Latin-1)
        by checking decodability.
        """
        # Check for UTF-8-BOM first
        if content.startswith(b"\xef\xbb\xbf"):
            return "utf-8-sig"
        try:
            content.decode("utf-8")
            return "utf-8"
        except UnicodeDecodeError:
            try:
                content.decode("latin-1")
                return "latin-1"
            except UnicodeDecodeError:
                return "ascii"

    @staticmethod
    def sanitize_cell_value(val: Any) -> Any:
        """
        Sanitizes a cell value to prevent CSV / Spreadsheet formula injection.
        If a cell starts with =, +, -, or @, we prepend a single quote ' to treat it as text.
        """
        if isinstance(val, str):
            val_str = val.strip()
            if val_str and val_str[0] in ('=', '+', '-', '@'):
                return f"'{val_str}"
            return val_str
        return val

    @classmethod
    def sanitize_dataframe(cls, df: pd.DataFrame) -> pd.DataFrame:
        """Applies sanitization across all cell values in a dataframe."""
        return df.map(cls.sanitize_cell_value)

    @classmethod
    def process_csv(cls, content: bytes) -> Tuple[int, int, List[str], List[Dict[str, Any]], str]:
        """
        Processes a CSV file, counts rows and columns, gets headers,
        and returns a formula-sanitized 10-row preview list.
        Returns:
            (row_count, column_count, column_headers, preview_rows, encoding)
        """
        encoding = cls.detect_encoding(content)
        try:
            # Wrap bytes in a file-like stream
            data_stream = io.BytesIO(content)
            
            # Read metadata first without loading entire file if it's very large
            # We will use pandas chunksize to compute dimensions or read fully if memory allows
            # Let's read the full dataframe safely for files under 100MB
            df = pd.read_csv(data_stream, encoding=encoding, keep_default_na=False)
            
            row_count = len(df)
            column_count = len(df.columns)
            columns = [str(col) for col in df.columns]
            
            # Extract first 10 rows for preview
            preview_df = df.head(10)
            sanitized_preview_df = cls.sanitize_dataframe(preview_df)
            
            # Convert to list of dicts
            preview_data = sanitized_preview_df.to_dict(orient="records")
            
            return row_count, column_count, columns, preview_data, encoding
        except Exception as e:
            print(f"CSV Processing Error: {e}")
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"CSV parsing failed: {str(e)}"
            )
