"""Generate both static room layers from the repository root (Python, NumPy, Pillow)."""
import math
import random
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
(ROOT / "public/art/locker").mkdir(parents=True, exist_ok=True)
hx = lambda h:tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
B4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]])/16-.47
W, H = 560, 270
C = 210
PX = 217
AY = 232
WALL = ["#0F0F15", "#1F1F2D", "#2D2E46", "#3F485C", "#526370"]
STALL = ["#0F0F15", "#191925", "#2C344B", "#415D70", "#5E898C"]
WOOD = ["#261718", "#4B2D25", "#6D4F36", "#B27D4D", "#BAA982"]
FLOOR = ["#0E0E22", "#131A36", "#1D2C45", "#294052", "#526370"]
METAL = ["#0B0B0E", "#1F222D", "#384047", "#5A656E", "#A9B8CC"]
CLOTH = ["#5D5D79", "#8A95A8", "#BFCCCF", "#EDEDE8", "#F3F6F5"]
XW = ["#07070E", "#0C1818", "#1A3240", "#24454C", "#526370"]
PINE = ["#0C1818", "#1A4235", "#296B3F", "#458745", "#5FE09A"]

def render(xmas):
    rnd = random.Random(7)
    yy, xx = np.mgrid[0:H, 0:W]
    v = np.zeros((H, W))
    ramp = np.zeros((H, W), int)
    RS = []
    def mat(r):
        r = tuple(r)
        if r not in RS:
            RS.append(r)
        return RS.index(r)
    def box(x0,y0,x1,y1,r,b):
        v[y0:y1, x0:x1] = b
        ramp[y0:y1, x0:x1] = mat(r)
    wall = XW if xmas else WALL
    BY = AY-4  # wall foot
    box(0, 0, W, BY, wall, 1.1)
    for y in range(6,BY,18):
        # painted block courses
        v[y, :]-=.55
        for x in range((y//18%2)*17,W,34):
            v[y:y+18, x]-=.45
    box(0, 0, W, 16, wall, .3)
    box(0, 16, W, 18, METAL, 1.6)   # ceiling duct
    for x in range(20,W,64):
        v[4:16, x]+=1
    # floor
    box(0, BY, W, H, FLOOR, 1.55)
    for i, y in enumerate(range(BY, H, 8)):
        v[y, :]-=.6
        for x in range((i%2)*14-3, W, 28):
            if x>=0:
                v[y:y+8, x]-=.45
    box(0, BY-5, W, BY, WOOD, 1.2)
    v[BY-5]+=.8
    # door to the tunnel
    dx0, dx1, dy = 58, 106, 112
    box(dx0-5, dy-5, dx1+5, BY, METAL, 2.2)
    v[dy-5, dx0-5:dx1+5]+=1
    box(dx0, dy, dx1, BY, wall, 0)
    # stalls
    TOP = 74
    X0, X1 = C-92, C+92
    box(X0-4, TOP, X1+4, BY, WOOD, 1.7)
    for a, b in((C-92, C-44), (C-40, C+40), (C+44, C+92)):
        box(a, 98, b, BY, STALL, 1.35)
        box(a, TOP+4, b, 94, STALL, .9)
        for x in range(a+8,b,12):
            v[98:BY, x]-=.35
        v[98:103, a:b]-=.6
        v[98:BY, a:a+2]-=.6
        v[98:BY, b-3:b]-=.5
    v[TOP]+=1.2
    v[94]+=1.3
    v[97, X0:X1]-=.8
    for x in(X0-4,C-44,C+40,X1):
        v[TOP:BY, x]+=.9
    # shelf goods
    def towelroll(x,y,r):
        box(x, y, x+14, y+7, r, 2.6)
        v[y+6, x:x+14]-=1
        v[y, x:x+14]+=.6
        v[y+1:y+6, x+4]-=.8
        v[y+1:y+6, x+9]-=.8
    towelroll(C-88, 87, CLOTH)
    towelroll(C-73, 87, CLOTH)
    towelroll(C-81, 80, CLOTH)
    box(C+50, 84, C+66, 94, METAL, 2.2)
    v[84, C+50:C+66]+=1
    box(C+56, 82, C+60, 84, METAL, 3)
    # neighbours beyond X1: tactics board
    bx = C+108
    box(bx, 96, bx+58, 152, WOOD, 2)
    box(bx+2, 98, bx+56, 150, ["#102320", "#1A4231", "#206437", "#2A8331", "#4D9A3D"], 1.7)
    # far bench + lockers under card column
    for x in range(C+184,W-8,40):
        box(x, 86, x+36, BY, METAL, 1.35)
        v[86:BY, x]+=.7
        v[86:BY, x+35]-=.8
        for i in range(4): v[92+i*4:94+i*4, x+9:x+27] = .5
        v[150:158, x+29:x+31]+=1.4
    # bench
    BT = AY-38
    bx0, bx1 = X0-10, X1+10
    box(bx0, BT+7, bx1, BY, STALL, .1)
    box(bx0, BT, bx1, BT+7, WOOD, 2.9)
    v[BT+2, bx0:bx1]-=.5
    v[BT+4, bx0:bx1]-=.4
    box(bx0, BT+7, bx1, BT+12, WOOD, 1.9)
    v[BT+11, bx0:bx1]-=.9
    for x in(bx0+8,C-52,C+50,bx1-12):
        box(x, BT+12, x+4, AY+2, METAL, 2.1)
        v[BT+12:AY+2, x]+=.8
    # shadow under bench on floor
    v[BY:AY+3, bx0:bx1]-=1.1
    # ---- light
    L = 2.0*np.clip(1-((xx-C+4)/118.)**2-((yy-132)/128.)**2, 0, 1)*(yy<BY)
    L+=1.7*np.clip(1-((xx-C-2)/96.)**2-((yy-AY-10)/34.)**2, 0, 1)*(yy>=BY)
    L+=.35*np.clip(1-abs(xx-(C+260))/150., 0, 1)*(yy<BY)

    dl = np.clip(1-abs(xx-(82+(yy-BY)*.5))/(28+(yy-BY)*.9), 0, 1)*(yy>=BY)*1.5
    L+=dl
    ao = np.where((yy<60), -.5*(1-yy/60.), 0)
    val = v+L+ao
    q = np.floor(val+np.clip(B4[yy%4, xx%4]*.1, -.05, .05)).astype(int).clip(0, 4)
    pal = np.array([[hx(c) for c in r] for r in RS])
    out = pal[ramp, q].astype(np.uint8)
    def px(x,y,c,w=1,h=1):
        out[y:y+h, x:x+w] = hx(c)
    # door view: real stadium backdrop at 1:1
    bg = np.array(Image.open(ROOT / f"public/art/stadiums/{'christmas' if xmas else 'matchday'}-backview-backdrop.png").convert('RGB'))
    out[dy:dy+84, dx0:dx1] = bg[10:94, 22:22+dx1-dx0]
    out[dy+62:dy+84, dx0:dx1] = bg[130:152, 22:22+dx1-dx0]
    t = ["#454A72", "#7599BD", "#9EC2D1"] if xmas else ["#1A4231", "#206437", "#2A8331"]
    for y in range(dy+84, BY):
        for x in range(dx0,dx1):
            out[y, x] = hx(t[1+((x+y//3)//9)%2] if y>dy+87 else t[0])
    px(dx0, dy, "#0B0B0E", 2, BY-dy)
    px(dx1-2, dy, "#0B0B0E", 2, BY-dy)
    px(dx0, dy, "#0B0B0E", dx1-dx0, 2)
    # tactics board joke
    for x in range(bx+4,bx+54):
        out[124, x] = hx("#93A993")
    for a in range(0, 360, 12):
        out[int(124+9*math.sin(math.radians(a))), int(bx+29+9*math.cos(math.radians(a)))] = hx("#93A993")
    for (x, y) in((8, 8), (20, 14), (40, 10), (12, 36), (44, 40)):
        px(bx+x, 103+y-3, "#FF7A6B", 2, 2)
        px(bx+x+4, 103+y+1, "#F9F9F6", 1, 1)
    for i in range(20):
        out[139-i+int(3*math.sin(i/3)), bx+14+i*3//2] = hx("#FFC83D")
    px(bx+42, 117, "#FFC83D", 4, 1)
    px(bx+44, 118, "#FFC83D", 1, 4)
    # lamp
    ly = 48
    px(C-22, ly-4, "#1F222D", 44, 4)
    px(C-20, ly, "#FBD65D", 40, 2)
    px(C-18, ly, "#FAFAE0", 36, 1)
    px(C-1, 18, "#1F222D", 2, ly-22)
    for i, (w0, al) in enumerate(((34, .05), (22, .05))):
        for y in range(ly+2, AY-42):
            hw = int(w0+(y-ly)*.42)
            s = out[y, C-hw:C+hw].astype(float)
            out[y, C-hw:C+hw] = (s+al*np.array(hx("#F7EDA3"))).clip(0, 255)
    # Warm enamel near the lamp, fading into blue steel below the shoulders.
    panel = out[98:BT, C-40:C+40]
    fall = np.clip(1-(yy[98:BT, C-40:C+40]-98)/65., 0, 1)
    panel[:] = np.minimum(255, panel+np.floor(fall*5)[:, :, None]*[8, 5, 2])
    for x in (C-94, C-42, C+42, C+94):
        for y in (77, 95, 189):
            px(x, y, "#4B2D25", 1, 2)
            px(x, y, "#BAA982")
    # Water bottles, tape, folded training bibs
    for x, h in [(236, 11), (242, 9), (248, 12)]:
        px(x, 94-h, "#18314A", 5, h)
        px(x+1, 93-h, "#FF7A6B", 3, 2)
        px(x+1, 96-h, "#5E898C", 3, h-3)
        px(x+1, 90, "#BFCCCF", 3, 2)
    for y in (90, 86):
        px(174, y, "#24454C", 19, 4)
        px(175, y, "#458745", 17, 2)
        px(177, y, "#BAA982", 2, 2)
    for x in (120, 158, 260, 295):
        px(x, BT+8, "#4B2D25", 2, 2)
        px(x, BT+8, "#BAA982")
    # LED nameplate
    px(C-40, 99, "#0D0D11", 80, 11)
    px(C-39, 100, "#15161E", 78, 9)
    # boots under bench, kit bag
    def boot(x,y,c):
        px(x, y, "#0B0B0E", 9, 4)
        px(x+1, y-3, c, 4, 4)
        px(x+1, y, c, 7, 2)
        px(x+1, y-3, "#F9F9F6", 2, 1)
    boot(C-82, BY-1, "#E84C3D")
    boot(C-71, BY-1, "#E84C3D")
    px(C+58, BY-15, "#1F222D", 32, 16)
    px(C+59, BY-14, "#2C344B", 30, 6)
    px(C+59, BY-8, "#191925", 30, 8)
    px(C+66, BY-18, "#5A656E", 16, 1)
    px(C+66, BY-18, "#5A656E", 1, 4)
    px(C+81, BY-18, "#5A656E", 1, 4)
    px(C+59, BY-9, "#FF7A6B", 30, 1)
    # christmas
    if xmas:
        bulbs = ["#FAAC38", "#F91F52", "#13EC78", "#47B2F5"]
        for i, x in enumerate(range(X0-4, X1+4)):
            u = (x-X0)%46
            y = TOP-1+int(7*(1-((u-23)/23.)**2))
            px(x, y, PINE[1], 1, 3)
            if x%3:
                px(x, y, PINE[2], 1, 1)
            if i%8==4:
                px(x, y+3, bulbs[(i//8)%4], 2, 2)
        for x in range(dx0-5,dx1+5):
            px(x, dy-7, PINE[2 if x%3 else 1], 1, 4)
        for i in range(8):
            px(dx0-2+i*7, dy-4, bulbs[i%4], 2, 2)
        # stocking (a football sock) on the stall post
        px(C-46, 130, "#F3F7F7", 9, 4)
        px(C-45, 134, "#C32427", 7, 12)
        px(C-45, 138, "#F3F6F5", 7, 2)
        px(C-49, 146, "#C32427", 11, 5)
        px(C-49, 150, "#8D1A36", 11, 1)
        for _ in range(40):
            x = rnd.randrange(dx0-2, dx1+20)
            y = BY+int(abs(rnd.gauss(0, 5)))
            if y<H:
                px(x, y, "#CAE0E2", 2, 1)
        # small tree right of stalls
        tx = C+112
        for i in range(44):
            hw = 2+ (i%15)*0.7+i*.22
            for x in range(int(tx-hw),int(tx+hw)):
                px(x, BY-52+i, PINE[1 if x>tx+hw*.3 else 2])
        px(tx-2, BY-8, "#4B2D25", 4, 8)
        px(tx-1, BY-56, "#FDF4B9", 3, 3)
        for i in range(11):
            px(tx-9+rnd.randrange(18), BY-34+i*2, bulbs[i%4], 2, 2)
    # ball
    bxl, byl = PX+16, AY+3
    for j in range(-6, 7):
        for i in range(-6, 7):
            d = i*i+j*j
            if d<=38:
                c = "#58586A" if d>30 else ("#DB5B06" if xmas else ("#F1F3F3" if i+j<1 else "#BBC5C9"))
                if xmas and d<=30 and i+j<0:
                    c = "#EE9D2A"
                if d<=30 and ((abs(i)<2 and abs(j)<2) or (abs(i-4)<2 and abs(j-3)<2) or (abs(i+4)<1 and abs(j-3)<2) or(abs(i-1)<2 and j==-5)):
                    c = "#3A3D52"
                px(bxl+i, byl+j, c)
    return out

for theme in ("matchday", "christmas"):
    Image.fromarray(render(theme=="christmas")).save(ROOT / "public/art/locker" / (theme+".png"))
