import math

EARTH_RADIUS_M = 6_371_000
DESCRIPTOR_LENGTH = 128


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two points in metres."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(math.sqrt(a))


def valid_descriptor(values: list[float]) -> bool:
    # face-api descriptors are 128 floats, each well inside [-1, 1].
    return len(values) == DESCRIPTOR_LENGTH and all(math.isfinite(v) and -1.0 <= v <= 1.0 for v in values)


def descriptor_distance(a: list[float], b: list[float]) -> float:
    return math.dist(a, b)
