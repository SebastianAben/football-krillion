"""Option A proof sheets (docs/pb04-animation-revision-spec.md §E.5).

Usage (Pillow required):
  node scripts/bake-option-a.mjs --out <newDir>
  python3 scripts/option-a-proof-sheet.py <newDir> <oldAtlasDir> <outDir>

Writes proof-human.png, proof-bear.png (old -> new replacement pairs plus one run-up strip per
clip) and proof-keeper.png (bucket 96 pairs, all 32 frames, and the 24-frame 20 px set).
The CLIPS table mirrors src/engine/stage/optionABeats.ts.
"""
import json, sys, os
from PIL import Image, ImageDraw, ImageFont
NEW = sys.argv[1]; OLD = sys.argv[2]; OUT = sys.argv[3]
SCALE = 2
nm = json.load(open(os.path.join(NEW, "atlas-manifest.json")))
om = json.load(open(os.path.join(OLD, "atlas-manifest.json")))
font = ImageFont.load_default()
BG = (24, 40, 30, 255)

def cell(img, meta, crop):
    x, y, w, h = meta["rect"]
    c = img.crop((x, y, x + w, y + h))
    if crop: c = c.crop(crop)
    return c

# Beat lists (pre-contact + contact + first follow) mirrored from src/engine/stage/optionABeats.ts
CLIPS = {
 "1 back_post DART": ["sprint_2","sprint_3","sprint_0","dart_lunge","sidefoot_contact","sidefoot_follow"],
 "2 rebound POUNCE": ["poach_ready","chop_0","chop_1","sprint_1","sprint_2","sidefoot_contact","sidefoot_follow"],
 "3 walk_in STROLL": ["run_1","carry_tap","run_3","chop_1","run_0","touch_round","walk_2","walk_3","sole_roll","toe_tap","celebrate_point"],
 "4 near_post STAB": ["idle_1","chop_1","chop_0","stab_cock","stab_contact","stab_follow"],
 "5 finesse STUTTER": ["run_1","run_2","chop_0","chop_1","idle_1","sidefoot_contact","sidefoot_follow"],
 "6 header ACCEL": ["run_2","run_3","sprint_0","header_launch","header_strike_smear","header_strike_smear_clean"],
 "7 curler ARC": ["run_0","run_1","run_2","windup_34","smear_instep","contact_instep","wrap_follow"],
 "8 knuckle STANCE": ["knuckle_stance","chop_0","run_2","run_3","stab_cock","knuckle_contact","knuckle_freeze"],
 "9 half_volley SETTLE": ["walk_2","walk_3","chop_0","chop_1","chest_control","idle_1","volley_smear","volley_smear_clean","volley_follow"],
 "10 thunder SPRINT": ["sprint_0","sprint_1","sprint_2","sprint_3","bound_air","backswing_power","laces_smear","laces_contact","laces_follow"],
 "11 bicycle SCISSOR": ["bicycle_shift","bicycle_load","bicycle_smear","bicycle_contact","bicycle_land"],
 "12 trivela SWAG": ["walk_0","walk_1","run_2","trivela_windup","trivela_smear","trivela_smear_clean","trivela_follow"],
 "13 lob LOOKUP": ["look_up","run_0","run_1","stab_cock","chip_contact","chip_follow"],
 "14 meteor CHARGE": ["walk_0","walk_1","charge_crouch","laces_smear_clean","laces_contact","laces_follow"],
 "15 rabona CROSS(m)": ["walk_0","walk_1","walk_2","rabona_cross_load","rabona_cross_smear","rabona_cross_smear_clean","rabona_follow"],
 "16 fingertip POWER": ["sprint_1","sprint_2","backswing_power","laces_smear","laces_contact","laces_follow"],
 "17 woodwork CUT": ["cut_drag","chop_1","windup_34","smear_instep","contact_instep","wrap_follow"],
 "18 skied SNATCH": ["run_2","run_3","hurry_lean_back","laces_smear_clean","lean_back_strike"],
}
PAIRS = [("run_0","run_0"),("run_1","run_1"),("run_0","sprint_0"),("run_1","sprint_1"),("run_0","walk_0"),("run_1","walk_1"),
 ("run_0","chop_0"),("idle_1","poach_ready"),("run_0","dart_lunge"),("idle_0","knuckle_stance"),("idle_0","look_up"),
 ("windup_34","charge_crouch"),("windup_34","cut_drag"),("windup_34","backswing_power"),("run_1","bound_air"),
 ("windup_34","stab_cock"),("windup_34","rabona_cross_load"),("run_2","hurry_lean_back"),("smear_instep","laces_smear"),
 ("contact_instep","laces_contact"),("wrap_follow","laces_follow"),("contact_instep","stab_contact"),("wrap_follow","stab_follow"),
 ("contact_instep","knuckle_contact"),("run_1","knuckle_freeze"),("contact_instep","chip_contact"),("wrap_follow","chip_follow"),
 ("run_0","touch_round"),("run_0","carry_tap"),("run_0","sole_roll"),("run_0","toe_tap"),("bicycle_load","bicycle_shift")]
CROP = (30, 18, 146, 172)

def striker_proof(body, img_name, out_name):
    new = Image.open(os.path.join(NEW, img_name)).convert("RGBA")
    old = Image.open(os.path.join(OLD, img_name)).convert("RGBA")
    cw, ch = CROP[2]-CROP[0], CROP[3]-CROP[1]
    pair_cols = 8
    pair_w = cw*2 + 12
    rows_pairs = (len(PAIRS) + pair_cols - 1)//pair_cols
    strip_cols = max(len(v) for v in CLIPS.values())
    W = max(pair_cols*pair_w, 150 + strip_cols*cw) + 20
    H = 30 + rows_pairs*(ch+16) + 30 + len(CLIPS)*(ch+14) + 10
    sheet = Image.new("RGBA", (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((8, 8), f"{body}: old (left) -> new (right) replacement pairs", fill=(255,230,120,255), font=font)
    for i,(o,n) in enumerate(PAIRS):
        r, c = divmod(i, pair_cols)
        x = 10 + c*pair_w; y = 26 + r*(ch+16)
        sheet.alpha_composite(cell(old, om[body]["frames"][o], CROP), (x, y+12))
        nmeta = nm[body]["frames"][n]
        sheet.alpha_composite(cell(new, nmeta, CROP), (x+cw+4, y+12))
        # number panel marker
        if nmeta["showNumber"]:
            px = x+cw+4 + nmeta["nx"]-7-CROP[0]; py = y+12 + nmeta["ny"]-CROP[1]
            d.rectangle((px-1, py-1, px+15, py+9), outline=(255,255,0,255))
        d.text((x, y), f"{o} > {n} [{nmeta['cls']}]", fill=(220,220,220,255), font=font)
    y0 = 26 + rows_pairs*(ch+16) + 10
    d.text((8, y0), f"{body}: per-clip run-up strips (pre-contact beats > contact > follow)", fill=(255,230,120,255), font=font)
    y0 += 20
    for j,(name, ids) in enumerate(CLIPS.items()):
        y = y0 + j*(ch+14)
        d.text((8, y + ch//2), name, fill=(200,240,255,255), font=font)
        for k, fid in enumerate(ids):
            x = 150 + k*cw
            sheet.alpha_composite(cell(new, nm[body]["frames"][fid], CROP), (x, y+10))
            d.text((x+2, y), fid[:18], fill=(170,170,170,255), font=font)
    sheet = sheet.resize((sheet.width*SCALE//2*2//2, sheet.height*SCALE//2*2//2), Image.NEAREST) if SCALE==1 else sheet
    sheet.save(os.path.join(OUT, out_name))
    print("wrote", out_name, sheet.size)

def keeper_proof():
    new = Image.open(os.path.join(NEW, "keeper-option-a-sheet.png")).convert("RGBA")
    old = Image.open(os.path.join(OLD, "keeper-option-a-sheet.png")).convert("RGBA")
    nb = nm["keeper"]["buckets"]["96"]; ob = om["keeper"]["buckets"]["96"]
    cw, ch = nb["cellW"], nb["cellH"]
    def kcell(img, b, fid):
        x,y,w,h = b["rects"][fid]; return img.crop((x,y,x+w,y+h))
    pairs = [("set","set"),("dive_low_l","dive_low_l"),("set","push_l"),("set","shuffle_l"),("rush_0","backpedal_0"),
             ("parry","jump_reach"),("parry","parry_low_l"),("dive_low_l","smother_l"),("land_slide_l","lie_beaten_l"),
             ("beaten","get_up_l"),("beaten","kneel_beaten"),("ready_0","watch_up"),("beaten","beaten"),("recover","recover")]
    cols = 4
    pw = cw*2 + 16
    rows = (len(pairs)+cols-1)//cols
    W = cols*pw + 20
    # second section: full new 96 bucket (32 frames) and 20 bucket (24)
    H = 30 + rows*(ch+18) + 30 + 4*(ch+14) + 30 + 3*(nm["keeper"]["buckets"]["20"]["cellH"]*3+14)
    sheet = Image.new("RGBA", (W, H), BG); d = ImageDraw.Draw(sheet)
    d.text((8,8),"keeper bucket 96: old (left) -> new (right)", fill=(255,230,120,255), font=font)
    for i,(o,n) in enumerate(pairs):
        r,c = divmod(i, cols); x = 10 + c*pw; y = 26 + r*(ch+18)
        if o in ob["rects"]: sheet.alpha_composite(kcell(old, ob, o), (x, y+12))
        sheet.alpha_composite(kcell(new, nb, n), (x+cw+4, y+12))
        d.text((x,y), f"{o} > {n} [{nb['cls'][n]}]", fill=(220,220,220,255), font=font)
    y0 = 26 + rows*(ch+18) + 10
    d.text((8,y0),"keeper bucket 96: all 32 new frames", fill=(255,230,120,255), font=font); y0 += 18
    for i,fid in enumerate(nb["frames"]):
        r,c = divmod(i, 8); x = 10 + c*(cw//1 - 0) * 1
        x = 10 + c*((W-20)//8); y = y0 + r*(ch+14)
        sheet.alpha_composite(kcell(new, nb, fid).resize((cw*((W-20)//8)//cw, ch), Image.NEAREST) if False else kcell(new, nb, fid), (x, y+10))
        d.text((x, y), fid, fill=(170,170,170,255), font=font)
    y0 += 4*(ch+14) + 10
    sb = nm["keeper"]["buckets"]["20"]
    d.text((8,y0),"keeper bucket 20 (24-frame small set, shown 3x)", fill=(255,230,120,255), font=font); y0 += 18
    for i,fid in enumerate(sb["frames"]):
        r,c = divmod(i, 8); x = 10 + c*((W-20)//8); y = y0 + r*(sb["cellH"]*3+14)
        sheet.alpha_composite(kcell(new, sb, fid).resize((sb["cellW"]*3, sb["cellH"]*3), Image.NEAREST), (x, y+10))
        d.text((x, y), fid, fill=(170,170,170,255), font=font)
    sheet.save(os.path.join(OUT, "proof-keeper.png")); print("wrote proof-keeper.png", sheet.size)

striker_proof("striker", "striker-option-a-sheet.png", "proof-human.png")
striker_proof("bear", "bear-option-a-sheet.png", "proof-bear.png")
keeper_proof()
