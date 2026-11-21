from pydantic import BaseModel


class CreateSession(BaseModel):
    customer_lang: str | None = None  # None = auto-detect from speech
    merchant_lang: str | None = None
    greet: bool = True


class UpdateSession(BaseModel):
    customer_lang: str | None = None  # "auto" unlocks detection
    merchant_lang: str | None = None


class UpdateLine(BaseModel):
    status: str | None = None  # pending | packed | out_of_stock
    quantity: float | None = None


class TextTurn(BaseModel):
    text: str
