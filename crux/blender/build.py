import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
for n in sys.argv[1:] or ['holds', 'animals', 'soft', 'things']: t = time.time(); importlib.import_module(n).build(); print(n, 'took', round(time.time() - t), 's')
