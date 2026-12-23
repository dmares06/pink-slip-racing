import sys
from PIL import Image
n=sys.argv[1:];w=800;ims=[Image.open(f'test/shots/{x}.png').convert('RGB') for x in n]
ims=[i.resize((w,int(i.height*w/i.width))) for i in ims];h=ims[0].height;r=(len(ims)+1)//2
o=Image.new('RGB',(w*2,h*r))
for k,i in enumerate(ims):o.paste(i,((k%2)*w,(k//2)*h))
o.save('test/shots/_sheet.png')
