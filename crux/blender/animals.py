from kit import *
FUR, FUR2, CREAM, NOSE, INK, EYE = hexc(0xdf9450), hexc(0x9c5526), hexc(0xf8efdf), hexc(0xdc8078), hexc(0x17171a), hexc(0x9dc457)

def cat():
    body = [B((0, .205, .02), (.072, .078, .16), FUR), B((0, .215, .125), (.068, .078, .075), FUR), B((0, .198, -.125), (.078, .086, .082), FUR), limb((0, .225, .13), (0, .268, .185), .06, .05, FUR)]
    for s in (-1, 1): body += [B((s * .044, .185, .125), (.034, .062, .046), FUR), B((s * .05, .18, -.125), (.036, .068, .062), FUR)]
    ob = sculpt(body, .0055, .016); marks = [(B((0, .13, .16), (.045, .1, .075), CREAM), .02), (B((0, .115, .02), (.05, .035, .13), CREAM), .03)]
    # tabby stripes over the back, narrowing down the sides
    for i in range(8): marks.append((B((0, .285, .125 - i * .043), (.13, .075 + .012 * (i % 2), .0085), FUR2, rot=(.22, 0, 0)), .006))
    marks.append((B((0, .30, -.03), (.011, .045, .2), FUR2), .008))
    lo = lighter(ob, 5200); export('cat_body', lo, paint(lo, body, marks), occlusion(lo, .1, 40, floor=0), .6)
    head = [B((0, .032, .012), (.078, .069, .068), FUR), B((0, .0, .062), (.043, .032, .036), CREAM), B((0, -.022, .06), (.028, .017, .028), CREAM)]
    for s in (-1, 1): head += [B((s * .046, .012, .04), (.036, .034, .035), FUR), B((s * .018, .003, .082), (.02, .017, .019), CREAM), limb((s * .046, .075, .006), (s * .062, .138, .0), .03, .006, FUR)]
    cut = [B((s * .055, .108, .026), (.017, .034, .017), NOSE, rot=(0, 0, -s * .24)) for s in (-1, 1)] + [B((s * .037, .045, .083), (.018, .02, .012), EYE) for s in (-1, 1)] + [limb((0, -.006, .102), (0, -.016, .1), .002, .002, INK)]
    ob = sculpt(head, .0038, .007, cut); m = [(limb((x, .115, .045), (x * .7, .073, .078), .0055, .004, FUR2), .005) for x in (-.03, 0, .03)] + [(limb((s * .062, .03, .058), (s * .082, .036, .02), .005, .004, FUR2), .005) for s in (-1, 1)] + [(limb((s * .06, .012, .056), (s * .08, .006, .02), .005, .004, FUR2), .005) for s in (-1, 1)]
    m += [(B((s * .055, .108, .024), (.016, .032, .02), NOSE, rot=(0, 0, -s * .24)), .006) for s in (-1, 1)] + [(limb((0, -.004, .1), (s * .014, -.017, .09), .0022, .002, INK), .003) for s in (-1, 1)]
    lo = lighter(ob, 6400); c = paint(lo, head, m); export('cat_head', lo, c, occlusion(lo, .06, 40), .6)
    leg = [limb((0, -.005, 0), (0, -.13, 0), .029, .019, FUR), B((0, -.152, .012), (.027, .0165, .036), CREAM)] + [B((x, -.155, .038), (.0105, .012, .014), CREAM) for x in (-.016, 0, .016)]
    ob = sculpt(leg, .004, .008); lo = lighter(ob, 900); export('cat_leg', lo, paint(lo, leg, [(limb((-.04, -.06, .0), (.04, -.065, .0), .006, .006, FUR2), .006), (limb((-.04, -.095, .0), (.04, -.1, .0), .005, .005, FUR2), .006)]), occlusion(lo, .06, 32), .6)
    # curled up asleep in a basket
    F = []; 
    for i in range(12):
        a = .35 + i * .31; k = math.sin((i + 2) / 14.5 * math.pi); F.append(B((math.cos(a) * .15, .065 + .028 * k, math.sin(a) * .15), (.062 + .042 * k, .06 + .036 * k, .062 + .042 * k), FUR))
    T = [B((math.cos(5.0 + i * .17) * (.225 - i * .004), .045, math.sin(5.0 + i * .17) * (.225 - i * .004)), (.03, .03, .03), FUR if i % 3 else FUR2) for i in range(12)]
    H = [B((.09, .15, .135), (.083, .07, .076), FUR), B((.09, .122, .2), (.043, .031, .034), CREAM)] + [limb((.09 + s * .045, .195, .125), (.09 + s * .064, .255, .115), .028, .005, FUR) for s in (-1, 1)]
    al = F + T + H; ob = sculpt(al, .0055, .009); m = [(B((math.cos(a) * .17, .15, math.sin(a) * .17), (.12, .085, .0095), FUR2, rot=(0, -a, 0)), .007) for a in np.arange(1.2, 4.2, .3)]
    m += [(limb((.09 + s * .055, .152, .193), (.09 + s * .024, .146, .206), .0055, .0055, INK), .004) for s in (-1, 1)] + [(B((.09, .136, .234), (.011, .009, .012), NOSE), .004)] + [(limb((.09 + x, .235, .15), (.09 + x * .7, .19, .2), .006, .005, FUR2), .005) for x in (-.03, 0, .03)]
    lo = lighter(ob, 6500); export('cat_asleep', lo, paint(lo, al, m), occlusion(lo, .14, 40, floor=0), .5)

GREY, DARK, NECK, NECK2, PINK, ORANGE = hexc(0x98a1ae), hexc(0x4b5360), hexc(0x3f8f78), hexc(0x83609a), hexc(0xd9766a), hexc(0xf0842c)
def pigeon():
    b = [B((0, .118, .0), (.062, .06, .108), GREY, rot=(-.16, 0, 0)), B((0, .137, .062), (.056, .062, .058), NECK2), limb((0, .165, .072), (0, .205, .085), .045, .03, NECK), limb((0, .115, -.07), (0, .092, -.165), .042, .016, GREY), B((0, .09, -.185), (.036, .008, .045), DARK)]
    b += [B((s * .03, .078, .0), (.022, .03, .026), GREY) for s in (-1, 1)]
    ob = sculpt(b, .0045, .012); lo = lighter(ob, 4200); export('pigeon_body', lo, paint(lo, b, [(B((0, .092, -.215), (.05, .02, .02), INK), .012)]), occlusion(lo, .1, 40, floor=0), .6)
    h = [B((0, .02, .012), (.033, .032, .037), GREY), limb((0, -.012, .0), (0, .012, .008), .029, .03, GREY), limb((0, .013, .044), (0, .006, .078), .0095, .0035, DARK), B((0, .021, .049), (.01, .0065, .009), CREAM)]
    ob = sculpt(h, .0026, .004); lo = lighter(ob, 2600); export('pigeon_head', lo, paint(lo, h, [(B((0, -.018, 0), (.04, .018, .04), NECK), .014)]), occlusion(lo, .05, 32), .65)
    # folded wing: a flattened teardrop, with the two dark bars every city pigeon has
    w = [B((.008, -.012, -.02), (.0135, .046, .07), GREY), limb((.008, -.02, -.05), (.0, -.045, -.15), .024, .006, GREY)]
    ob = sculpt(w, .0036, .012, ripple=lambda p: .0006 * np.sin(p[:, 1] * 330 + p[:, 2] * 60) * np.clip((-p[:, 2] - .01) / .05, 0, 1))
    m = [(limb((.02, .03, z), (.02, -.06, z - .022), .0065, .0065, DARK), .005) for z in (-.045, -.082)] + [(B((0, -.05, -.155), (.05, .03, .035), DARK), .015)]
    lo = lighter(ob, 1800); export('pigeon_wing', lo, paint(lo, w, m), occlusion(lo, .04, 32), .7)

WOOL, WOOL2, FACE, EAR, MARK, HOOF = hexc(0xf6efe2), hexc(0xe6dbc8), hexc(0x4a413c), hexc(0xd99a90), hexc(0x4f86b8), hexc(0x2b2523)
def lamb():
    def curls(p):
        # tight little curls: rounded cells pushed out of the fleece
        return np.array([-(.02 * max(0, .62 - noise.voronoi(Vector(q * 24))[0][0]) ** 1.0) + .004 * noise.noise(Vector(q * 60)) for q in p])
    b = [B((0, .4, 0), (.128, .13, .215), WOOL), B((0, .42, .12), (.115, .125, .1), WOOL), B((0, .4, -.13), (.125, .125, .105), WOOL), limb((0, .47, .15), (0, .53, .19), .082, .068, WOOL)]
    b += [B((s * .072, .3, z), (.05, .075, .058), WOOL) for s in (-1, 1) for z in (.13, -.14)] + [limb((0, .455, -.225), (0, .37, -.255), .03, .024, WOOL)]
    ob = sculpt(b, .0075, .025, ripple=curls); lo = lighter(ob, 9000); ao = occlusion(lo, .07, 40)
    m = [(limb((.0, .56, s * .035 - .04), (.13, .47, s * .035 - .03), .015, .013, MARK), .012) for s in (-1, 1)]
    c = paint(lo, b, m); k = np.clip(ao, 0, 1)[:, None]; c = c * (.9 + .1 * k) ; export('lamb_body', lo, c, ao, .45)
    h = [B((0, .037, .03), (.068, .073, .075), FACE), B((0, .004, .1), (.047, .046, .062), FACE), B((0, .016, .15), (.026, .017, .013), INK)]
    pom = [B((x, y, z), (.036, .032, .034), WOOL) for x, y, z in ((0, .118, .005), (-.035, .108, .0), (.035, .108, .0), (0, .112, .042), (-.028, .098, .036), (.028, .098, .036), (0, .1, -.04), (.045, .08, -.03), (-.045, .08, -.03))]
    cut = [limb((s * .011, .012, .166), (s * .016, .016, .16), .0035, .003, INK) for s in (-1, 1)] + [limb((0, -.004, .164), (0, -.02, .158), .002, .002, INK)] + [B((s * .058, .046, .083), (.012, .017, .014), INK) for s in (-1, 1)]
    ob = sculpt(h + pom, .0042, .008, cut, ripple=lambda p: curls(p) * np.clip((p[:, 1] - .07 - .5 * np.maximum(p[:, 2] - .04, 0)) / .02, 0, 1) * .7); lo = lighter(ob, 5200); export('lamb_head', lo, paint(lo, h + pom), occlusion(lo, .06, 40), .5)
    e = [B((.062, 0, 0), (.066, .013, .032), FACE, rot=(0, .1, 0))]; ob = sculpt(e, .004, .005, [B((.066, .013, .012), (.05, .012, .021), EAR)]); lo = lighter(ob, 700)
    export('lamb_ear', lo, paint(lo, e, [(B((.066, .01, .01), (.046, .011, .02), EAR), .006)]), occlusion(lo, .05, 32), .7)
    l = [limb((0, -.02, 0), (0, -.25, 0), .03, .0205, FACE), B((0, -.16, .002), (.026, .024, .027), FACE), limb((0, -.262, .003), (0, -.295, .006), .026, .029, HOOF)]
    ob = sculpt(l, .0045, .006, [limb((0, -.31, .036), (0, -.27, .036), .003, .003, HOOF)]); lo = lighter(ob, 900); export('lamb_leg', lo, paint(lo, l), occlusion(lo, .06, 32), .6)
def build():
    for f in (cat, pigeon, lamb): reset(); f()
    save('animals')
