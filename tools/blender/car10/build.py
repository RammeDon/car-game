"""Builds number 10 into bpy. Used by export.py and by the check pictures."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
def build():
    import foldkit, body, parts, interior; [m.build() for m in (body, parts, interior)]; return foldkit.OBJ
