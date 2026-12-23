cd "$(dirname "$0")"
(timeout 100 node conv.mjs supra >s1 2>&1)& (timeout 100 node conv.mjs gt500 m05 e30 ever>s2 2>&1)& (timeout 100 node conv.mjs p918 ferzor polestar goblin>s3 2>&1)& (timeout 100 node conv.mjs z280 nsx p930b sl300 punto>s4 2>&1)& wait; grep -h " hero\|Error\|rule" s1 s2 s3 s4 | cut -c1-200
