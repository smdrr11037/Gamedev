背景为160*120px，以左上角为原点，这些配件的位置在：

* hydraulic_press
    * 未按按键，左下角位置在(57,26)（左上角和上半部分在背景外，不可见，因此用左下角坐标）
    * 按下space，左上角位置在(57,10)
    * 如果可以，添加小动画（按压按键时，液压机从上面平移到下面）
* press/release：左上角在(47,19)，位置相同，按下space，仅press可见，松开仅release可见
* part：图层在 hydraulic_press 之上，左上角位于(62,0)

这些部件仅在 background 可见时可见，cover时不可见