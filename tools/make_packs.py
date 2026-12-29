"""Generates every JSON file of the add-on (run once; output is committed)."""
import json,os,uuid
from PIL import Image,ImageDraw
def w(p,d):
    os.makedirs(os.path.dirname(p),exist_ok=True)
    if isinstance(d,str):open(p,'w').write(d)
    else:json.dump(d,open(p,'w'),indent=1)
U=lambda s:str(uuid.uuid5(uuid.NAMESPACE_URL,'minefamily/'+s))
V=[2,0,0];E=[1,26,70]
def head(k):return {'name':f'MineFamily {k}','description':'A wolf-family life add-on: raise your pup with its mama.','uuid':U(k),'version':V,'min_engine_version':E}
w('addon/BP/manifest.json',{'format_version':2,'header':head('BP'),'modules':[{'type':'data','uuid':U('data'),'version':V},{'type':'script','language':'javascript','entry':'scripts/main.js','uuid':U('script'),'version':V}],
 'dependencies':[{'uuid':U('RP'),'version':V},{'module_name':'@minecraft/server','version':'2.12.0'},{'module_name':'@minecraft/server-ui','version':'2.4.0'}]})
w('addon/RP/manifest.json',{'format_version':2,'header':head('RP'),'modules':[{'type':'resources','uuid':U('res'),'version':V}]})
POSES=['none','carried','thrown','fallen','sleep','eat','happy','angry','scared','cry','jealous']
FOOD=['cooked_beef','cooked_porkchop','cooked_chicken','cooked_mutton','cooked_rabbit']
for e,hp,dmg,sp,box in [('mama',60,7,0.32,(0.8,1.9)),('pup',20,2,0.3,(0.5,0.85))]:
    tame={'minecraft:is_tamed':{},'minecraft:behavior.follow_owner':{'priority':5,'speed_multiplier':1.2,'start_distance':6 if e=='mama' else 3,'stop_distance':2},
      'minecraft:sittable':{},'minecraft:behavior.stay_while_sitting':{'priority':2}}
    if e=='mama':tame.update({'minecraft:behavior.owner_hurt_by_target':{'priority':1},'minecraft:behavior.owner_hurt_target':{'priority':2}})
    groups={'wild':{'minecraft:tameable':{'probability':0.5,'tame_items':FOOD if e=='mama' else ['bone']+FOOD,'tame_event':{'event':'minefamily:tamed','target':'self'}}},'tamed':tame}
    events={'minecraft:entity_spawned':{'add':{'component_groups':['wild']}},'minefamily:tamed':{'remove':{'component_groups':['wild']},'add':{'component_groups':['tamed']}}}
    if e=='pup':
        for n,sc,h in [(2,1.2,30),(3,1.4,40)]:
            groups[f'stage{n}']={'minecraft:scale':{'value':sc},'minecraft:health':{'value':h,'max':h},'minecraft:attack':{'damage':n+1}}
            events[f'minefamily:grow_{n}']={'add':{'component_groups':[f'stage{n}']}}
    groups['frozen']={'minecraft:movement':{'value':0}}
    events['minefamily:freeze']={'add':{'component_groups':['frozen']}};events['minefamily:unfreeze']={'remove':{'component_groups':['frozen']}}
    comp={'minecraft:type_family':{'family':['minefamily',e,'mob']},'minecraft:health':{'value':hp,'max':hp},'minecraft:movement':{'value':sp},'minecraft:attack':{'damage':dmg},
     'minecraft:collision_box':{'width':box[0],'height':box[1]},'minecraft:physics':{},'minecraft:pushable':{'is_pushable':True,'is_pushable_by_piston':True},'minecraft:persistent':{},'minecraft:nameable':{},
     'minecraft:navigation.walk':{'can_path_over_water':True,'avoid_damage_blocks':True},'minecraft:movement.basic':{},'minecraft:jump.static':{},'minecraft:can_climb':{},
     'minecraft:behavior.float':{'priority':0},'minecraft:behavior.melee_attack':{'priority':3,'speed_multiplier':1.3,'track_target':True},
     'minecraft:behavior.hurt_by_target':{'priority':3},'minecraft:behavior.random_stroll':{'priority':7,'speed_multiplier':0.8},
     'minecraft:behavior.look_at_player':{'priority':8,'look_distance':8},'minecraft:behavior.random_look_around':{'priority':9},
     'minecraft:damage_sensor':{'triggers':[{'on_damage':{'filters':{'test':'is_family','subject':'other','value':'minefamily'}},'deals_damage':'no'},{'cause':'fall','deals_damage':'no'}]}}
    if e=='mama':comp['minecraft:behavior.nearest_attackable_target']={'priority':4,'must_see':True,'entity_types':[{'filters':{'test':'is_family','subject':'other','value':'monster'},'max_dist':12}]}
    w(f'addon/BP/entities/{e}.json',{'format_version':'1.21.90','minecraft:entity':{'description':{'identifier':f'minefamily:{e}','is_spawnable':True,'is_summonable':True,'properties':{'minefamily:pose':{'type':'enum','values':POSES,'default':'none','client_sync':True}}},'component_groups':groups,'components':comp,'events':events}})
    w(f'addon/RP/entity/{e}.entity.json',{'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':f'minefamily:{e}','materials':{'default':'entity_alphatest'},
      'textures':{'default':f'textures/entity/{e}'},'geometry':{'default':f'geometry.minefamily.{e}'},
      'animations':{'idle':'animation.minefamily.idle','walk':'animation.minefamily.walk','sit':'animation.minefamily.sit','attack':'animation.minefamily.attack','look':'animation.common.look_at_target','run':'animation.minefamily.run',**{x:f'animation.minefamily.{x}' for x in POSES[1:]}},
      'scripts':{'animate':['idle',{'walk':"!query.is_sitting && query.property('minefamily:pose') == 'none'"},{'run':"query.modified_move_speed > 0.6 && query.property('minefamily:pose') == 'none'"},{'sit':"query.is_sitting && query.property('minefamily:pose') == 'none'"},{'attack':'variable.attack_time > 0'},'look']+[{x:f"query.property('minefamily:pose') == '{x}'"} for x in POSES[1:]]},
      'render_controllers':['controller.render.minefamily'],'spawn_egg':{'base_color':'#8a8f99' if e=='mama' else '#c9a06a','overlay_color':'#f4e9d0'}}}})
A=lambda b,**k:{'loop':True,'bones':b,**k}
S='math.cos(query.modified_distance_moved*38)*35*query.modified_move_speed'
w('addon/RP/animations/minefamily.animation.json',{'format_version':'1.8.0','animations':{
 'animation.minefamily.idle':A({'tail':{'rotation':[0,'math.sin(query.life_time*120)*10',0]},'body':{'position':[0,'math.sin(query.life_time*90)*0.15',0]},'arm_l':{'rotation':[0,0,68]},'arm_r':{'rotation':[0,0,-68]}}),
 'animation.minefamily.walk':A({'leg_l':{'rotation':[S,0,0]},'leg_r':{'rotation':['-('+S+')',0,0]},'arm_l':{'rotation':['-('+S+')*0.6',0,0]},'arm_r':{'rotation':['('+S+')*0.6',0,0]}}),
 'animation.minefamily.sit':A({'root':{'position':[0,-5,0]},'leg_l':{'rotation':[-85,-8,0]},'leg_r':{'rotation':[-85,8,0]}}),
 'animation.minefamily.attack':A({'arm_r':{'rotation':['-math.sin(variable.attack_time*180)*80',0,0]}})}})
w('addon/RP/render_controllers/minefamily.render_controllers.json',{'format_version':'1.8.0','render_controllers':{'controller.render.minefamily':{'geometry':'Geometry.default','materials':[{'*':'Material.default'}],'textures':['Texture.default']}}})
w('addon/RP/texts/en_US.lang','\n'.join(f'entity.minefamily:{e}.name={n}\nitem.spawn_egg.entity.minefamily:{e}.name=Spawn {n}' for e,n in [('mama','Mama Wolf'),('pup','Wolf Pup')])+'\n')
w('addon/RP/texts/languages.json',['en_US'])
def paw(size):
    im=Image.new('RGBA',(64,64),(34,40,66,255));d=ImageDraw.Draw(im);c=(244,233,208,255)
    d.ellipse((18,30,46,54),fill=c)
    for x,y in [(9,22),(20,9),(34,9),(45,22)]:d.ellipse((x,y,x+11,y+14),fill=c)
    return im.resize((size,size),Image.NEAREST)
for p in ['addon/BP/pack_icon.png','addon/RP/pack_icon.png','native/icon.png']:paw(128).save(p)

W=lambda a,f:f'math.sin(query.life_time*{f})*{a}'
def R(x=0,y=0,z=0):return {'rotation':[x,y,z]}
p='addon/RP/animations/minefamily.animation.json';d=json.load(open(p))
for n,b in {
 'run':{'body':R(18),'head':R(-12)},
 'carried':{'root':R(-12),'leg_l':R(W(30,400)),'leg_r':R('-'+W(30,400)),'head':R(8,0,W(8,160)),'tail':R(0,W(35,600))},
 'thrown':{'root':R('query.life_time*720'),'arm_l':R(0,0,-110),'arm_r':R(0,0,110),'leg_l':R(-40,0,-25),'leg_r':R(30,0,25)},
 'fallen':{'root':{'rotation':[-88,0,0],'position':[0,2,0]},'arm_l':R(0,0,-80),'arm_r':R(0,0,80),'leg_l':R(W(20,500),0,-20),'leg_r':R(0,0,20),'head':R(0,W(20,300))},
 'sleep':{'root':{'rotation':[0,0,88],'position':[0,3,0]},'head':R(15),'leg_l':R(-35),'leg_r':R(-20),'body':{'scale':['1+'+W(0.025,90),1,'1+'+W(0.025,90)]}},
 'eat':{'head':R('18+'+W(14,900)),'arm_l':R(-60,30,0),'arm_r':R(-60,-30,0)},
 'happy':{'root':{'position':[0,'math.abs('+W(4,500)+')',0]},'arm_l':R(0,0,-120),'arm_r':R(0,0,120),'tail':R(0,W(45,900)),'head':R(0,0,W(12,400))},
 'angry':{'body':R(14),'head':R(10,W(10,900)),'arm_l':R(-25,0,-20),'arm_r':R(-25,0,20),'leg_r':R('math.abs('+W(35,700)+')')},
 'scared':{'root':{'position':[W(0.5,2400),-3,0]},'head':R(22,W(14,800)),'arm_l':R(-100,35,0),'arm_r':R(-100,-35,0),'leg_l':R(-30),'leg_r':R(-30)},
 'cry':{'head':R('24+'+W(5,500)),'arm_l':R(-95,45,0),'arm_r':R(-95,-45,0),'body':R(W(4,700))},
 'jealous':{'head':R(-8,38,10),'body':R(0,18),'arm_l':R(-45,60,0),'arm_r':R(-45,-60,0),'tail':R(0,W(20,1200))}}.items():
    d['animations'][f'animation.minefamily.{n}']=A(b)
json.dump(d,open(p,'w'),indent=1)

S={'minefamily.call':['sounds/minefamily/call']}
for i in range(1,6):S[f'minefamily.voice{i}']=[f'sounds/minefamily/voice{i}']
w('addon/RP/sounds/sound_definitions.json',{'format_version':'1.14.0','sound_definitions':{k:{'category':'neutral','sounds':v} for k,v in S.items()}})
