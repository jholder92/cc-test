import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
for n in sys.argv[1:] or ['holds', 'animals', 'soft', 'things', 'gear', 'people', 'shop', 'retail', 'feast', 'fittings', 'facilities', 'stage', 'tilting', 'guitars', 'stars_who', 'friends', 'heads']:
    # one part of a set can be built on its own, as in people:heads
    t = time.time(); m, *part = n.split(':'); importlib.import_module(m).build(*part); print(n, 'took', round(time.time() - t), 's')
