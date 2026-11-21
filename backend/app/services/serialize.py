"""JSON shapes shared by the counter's catalogue and the merchant app."""

from app.data.inventory import Item
from app.services import catalog


def item_dict(i: Item, lang: str) -> dict:
    return {
        "sku": i.sku,
        "name": i.name,
        "local_name": catalog.item_name(i, lang),
        "names": i.names,
        "aliases": i.aliases,
        "emoji": i.emoji,
        "category": i.category,
        "unit": i.unit,
        "unit_local": catalog.unit_name(i.unit, lang),
        "pack": i.pack,
        "price": i.price,
        "stock": i.stock,
        "in_stock": i.in_stock,
        "image": i.image,
        "barcode": i.barcode,
    }
