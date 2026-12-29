---
author: "Leventure"
title: "算法说明（一）：基于连续介质解析模态积分与刚体杠杆的尖夹爪六维力纯数学建模方法"
date: "2026-12-10"
slug: tactile-gripper-force-continuum-model
description: "零神经网络、纯白盒的尖夹爪六维力解算：均匀线弹性光流积分为何失效、Hill 接触门控与 8 维几何模态如何破局、两阶段“先力后矩”的刚体杠杆，以及 13 场实测指标。"
tags: ["视触觉", "六维力", "连续介质力学", "解析建模", "刚体静力学"]
categories: ["视触觉"]
series: ["尖夹爪六维力建模"]
math: true
ShowToc: true
TocOpen: true
---

- **文档定位**：零神经网络（不依赖 PyTorch / ONNX Runtime）、纯白盒物理先验与连续介质力学解析积分的尖夹爪六维力解算方案（对应对比方案中的 **方法 ②：完整连续介质解析公式**）。
- **验证数据集**：`F:\尖夹爪验证工作\正式数据\MTGB012648003`（全量 13 场实测会话，`avg20` 真值口径，$-66\text{ ms}$ 对时，$15\text{ Hz}$ 评估）。
- **核心规格**：总标定系数 **2,610 个 `float32`**（体积 **`10.20 KB`**）；离线纯 CPU 闭式标定耗时 **`3.5 s`**；在线单帧纯数学计算量 **约 2.6 万次乘加**（比现役双头神经网络减少约 **120 倍**，纯 NumPy 耗时 `0.20 ms`，C 语言实现约 `0.02 ms`）。

---

## 1. 设计动机与物理建模思想

单目视触觉夹爪传感器通过内部相机观测弹性硅胶垫背面的散斑图案形变，目标是从当前帧图像 $I_t$、空载基准帧 $I_0$ 以及约 $\Delta t \approx 0.2\text{ s}$ 前的历史帧 $I_{t-\Delta t}$ 直接计算出接触六维力/力矩 $\mathbf{W} = [F_x, F_y, F_z, T_x, T_y, T_z]^T$（力单位 $\text{N}$，压缩时 $F_z < 0$；力矩单位 $\text{N}\cdot\text{m}$）。

若完全不使用神经网络，直接采用教科书式的“全垫均匀二维线弹性光流积分”，在法向力 $F_z$ 上会遭遇**固支边界高斯散度抵消瓶颈**：由于硅胶垫四周粘接固支在刚性金属夹爪壳体内（边界切向位移 $\mathbf{u}_{\parallel}|_{\partial\Omega} \equiv \mathbf{0}$），由二维高斯散度定理：

$$\iint_{\Omega} \left(\frac{\partial u}{\partial x} + \frac{\partial v}{\partial y}\right) dA = \oint_{\partial\Omega} \mathbf{u}_{\parallel} \cdot \mathbf{n}\, ds \equiv 0$$

压头正下方硅胶向外鼓胀产生的正散度（$\text{div} > 0$）与压头外围至金属壳体之间受挤压产生的负散度（$\text{div} < 0$）在全垫均匀求和时相互抵消（实测相关性仅 $-0.387$，线弹性模型留出集 $F_z\ R^2$ 仅 `0.306`）。

本方法完全从**连续介质接触力学先验**出发，分两阶段建立白盒解析数学模型：
1. **先验接触门控与空间几何模态分解**：用无学习参数的 Hill 型接触能量激活函数自动定位当前帧的实际接触斑掩膜 $w_i \in [0, a_i]$（屏蔽非接触区背景噪声），并将连续硅胶垫的本构响应投影到 **8 组光滑空间几何与固支边界硬化模态**（Saint-Venant 边界层、尖端-根部锥度梯度及二阶曲率）上；
2. **两阶段“先力后矩”刚体静力学解算**：
   - **第一阶段（三轴力 $F_x, F_y, F_z$）**：融合面内剪切弹性恢复、赫兹（Hertzian）$3/2$ 次幂局部硬化、不可压缩受限橡胶形状因子（Gent-Lindley 接触面积放大效应）、光流回对齐光度残差法向代理以及加载/卸载双向非对称粘弹性阻尼（Kelvin-Voigt / 滞回率项）；
   - **第二阶段（三轴力矩 $T_x, T_y, T_z$）**：利用解析压力中心（CoP）$(\bar{x}_c, \bar{y}_c)$ 与第一阶段求得的三轴力 $(\hat{F}_x, \hat{F}_y, \hat{F}_z)$，直接按**牛顿-欧拉刚体静力平衡方程 $\mathbf{T}_{\text{rigid}} = \mathbf{r}_{\text{CoP}} \times \hat{\mathbf{F}}$** 给出主干力矩（实测仅凭刚体项即可解释 $>97.4\%$ 的 $T_x, T_y$ 方差），再叠加接触斑内非对称压力分布力偶项。

![图 1 固支边界高斯散度抵消机理与先验 Hill 接触门控破局](/img/tactile-gripper-force-continuum-model/01_coord_gauss_and_hill_gate.png)

> **图 1 物理坐标系、固支边界散度抵消实测与先验 Hill 接触门控破局**：**(a)** 校正后 $168 \times 322$ 尖夹爪散斑图像坐标系及接触面相对 KWR75 力矩原点等效高度 $r_z \approx +19.36\text{ mm}$ 示意；**(b)** 独立测试场 `143308` 典型重载帧（$F_z = -23.80\text{ N}$）的面内位移矢量与二维散度场，中心向外鼓胀正散度（$+4.86$）与四周固支金属壁挤压负散度（$-4.45$）在全垫均匀求和时抵消达 $91.5\%$；**(c)** 无参 Hill 接触激活门控自动锁定实际接触斑权重 $w_i$、解析压力中心 $\text{CoP }(\bar{x}_c, \bar{y}_c)$ 与散布半径 $R_c$，彻底阻断外围抵消区与静止热噪声；**(d)** 式 (1) 死区去噪算子与式 (3) Hill 能量门控响应曲线。

---

## 2. 坐标系约定与离散网格预处理

### 2.1 传感器与图像坐标系物理对应关系
经四 Marker 透视与位置校正裁剪后，输入模型图像分辨率为 $W_{\text{img}} \times H_{\text{img}} = 168 \times 322$ 像素。通过 `MTGB012648003` 实测刚体静力学辨识确认：
- 图像水平向右 $+x_{\text{px}}$ 与六维力传感器 $+X_s$ 轴同向（平均像素尺度 $\approx 0.227\text{ mm/px}$）；
- 图像竖直向下 $+y_{\text{px}}$ 与六维力传感器 $-Y_s$ 轴同向（平均像素尺度 $\approx 0.173\text{ mm/px}$；顶行 `row = 0` 对应夹爪尖端 $+Y_s$，底行 `row = 15` 对应夹爪根部 $-Y_s$）；
- 硅胶接触作用面位于力传感器参考中心（KWR75 虚拟力矩原点）正上方等效高度 **$r_z \approx +19.36\text{ mm}$** 处（即切向力 $+F_x$ 产生正俯仰力矩 $+T_y \approx +r_z F_x$，切向力 $+F_y$ 产生负横滚力矩 $-T_x \approx -r_z F_y$）。

### 2.2 `16 × 8` 有效硅胶网格与强度量还原
前端基础编码器（同 `GripperEncoder`）在 $168 \times 322$ 校正灰度图上提取 12 个基础变形与光度平面及有效硅胶遮罩覆盖率 `coverage`，面积池化为 $13 \times 32 \times 16$，再通过 $2 \times 2$ 均值汇聚至 **$16 \times 8$ 宏观网格**（共 128 格，每格约 $3.6\text{ mm} \times 3.6\text{ mm}$，约对应 1 个物理散斑点距）。

筛选有效硅胶覆盖率 $a_i = \text{coverage}_i > 0.05$ 的网格，共得到 **$N_e = 104$ 个有效阵列单元**（总有效面积 $A_{\text{tot}} = \sum_{i=1}^{104} a_i$）。每个单元拥有归一化中心坐标 $(x_i, y_i) \in [-1, 1]^2$。

由于前端面积池化前已对各通道乘过二值硅胶遮罩，边缘半覆盖单元的值被面积比例 $a_i$ 衰减。为恢复硅胶实体上的**真实物理强度量**，并滤除相机静止热噪声，按式 (1) 进行还原与死区截断：

$$\tilde{q}_i = \operatorname{DZ}\!\left(\frac{q_i^{\text{pool}}}{\max(a_i, 0.15)},\; \tau_q\right), \qquad \operatorname{DZ}(z, \tau) = \begin{cases} \operatorname{sign}(z)\max(|z|-\tau, 0), & \text{带符号通道} \\ \max(z-\tau, 0), & \text{非负幅值通道} \end{cases} \tag{1}$$

各通道物理含义、缩放系数与死区阈值 $\tau_q$ 固定如下表：

| 通道序号 | 符号 | 物理量定义 | 死区阈值 $\tau_q$ | 量纲归一化系数 |
| :---: | :---: | --- | :---: | :---: |
| 0, 1 | $u_i, v_i$ | 面内水平、竖直光流位移（px） | `0.04` | `1.0` |
| 2 | $m_i$ | 位移幅值 $\sqrt{u_i^2 + v_i^2}$ | `0.07` | `1.0` |
| 3 | $\text{div}_i$ | 面内二维散度 $\partial_x u + \partial_y v$ | `0.015` | `1.0` |
| 4 | $\text{curl}_i$ | 面内二维旋度 $\partial_x v - \partial_y u$ | `0.015` | `1.0` |
| 5 | $\gamma_i$ | 面内偏剪切应变幅值 $\sqrt{(\partial_x u - \partial_y v)^2 + (\partial_y u + \partial_x v)^2}$ | `0.025` | `1.0` |
| 6, 7 | $\Delta I_i, \lvert\Delta I\rvert_i$ | 当前帧相对基准帧灰度差及其绝对值 | `1.2` | `× 0.05` |
| 8, 9 | $r_i, \lvert r\rvert_i$ | 光流回对齐灰度残差 $I(\mathbf{x}+\mathbf{u}) - I_0(\mathbf{x})$ 及其绝对值 | `1.2` | `× 0.05` |
| 10 | $c_{6,i}$ | 局部光度显著接触占比 $\mathbb{I}(\lvert\Delta I\rvert > 6)$ | `0.0` | `1.0` |

对约 $0.2\text{ s}$ 前的历史帧执行完全相同的还原，得到单元变化率（粘弹性速率代理）：
$$\dot{u}_i = u_i - u_i^{\text{prev}}, \quad \dot{v}_i = v_i - v_i^{\text{prev}}, \quad \dot{\gamma}_i = \gamma_i - \gamma_i^{\text{prev}}, \quad \dot{r}_i = r_i - r_i^{\text{prev}}, \quad \dot{|r|}_i = |r|_i - |r|_i^{\text{prev}}, \quad \dot{\text{div}}_i = \text{div}_i - \text{div}_i^{\text{prev}}, \quad \dot{\text{curl}}_i = \text{curl}_i - \text{curl}_i^{\text{prev}}$$

---

## 3. 先验物理算子与两阶段解析特征构造

### 3.1 固支边界拉普拉斯算子 $\mathbf{L}_{\text{Dir}}$ 与固支壁暴露度 $b_i$
在 $16 \times 8$ 网格上采用 8 邻域双线性四边形模板（正交邻格权重 $w_{\text{nbr}} = 1.0$，对角邻格权重 $w_{\text{nbr}} = 0.5$，归一化因子 $1/6$）。由于有效遮罩外的金属夹爪壳体满足固支条件 $\mathbf{u}_{\text{wall}} \equiv \mathbf{0}$：
- 若邻格 $j$ 在有效硅胶内，产生单元间弹性剪切恢复差 $(u_i - u_j)$；
- 若邻格位于有效硅胶外（即紧贴金属固支壁），产生边界固支恢复力 $(u_i - 0) = u_i$，并累加该单元的**固支壁暴露度 $b_i$**：

$$(\mathbf{L}_{\text{Dir}} u)_i = \frac{1}{6}\sum_{j \in \mathcal{N}_8(i)} w_{ij}(u_i - u_j \mathbb{I}_{j \in \Omega}), \qquad b_i = \frac{1}{6}\sum_{j \in \mathcal{N}_8(i) \setminus \Omega} w_{ij} \tag{2}$$

内部自由单元满足 $b_i = 0$，边缘及尖端窄顶单元 $b_i > 0$，自然刻画了 Saint-Venant 边界固支硬化强度。

### 3.2 先验接触激活门控 $w_i$、接触面积与解析压力中心（CoP）
定义单格综合变形强度 $e_i = \gamma_i + 0.6 |r|_i + 0.2 m_i$，采用无参 Hill 接触门控函数计算单元接触权重 $w_i$：

$$w_i = a_i \frac{e_i}{e_i + 0.12} \in [0, a_i] \tag{3}$$

未接触区域 $e_i = 0 \implies w_i \equiv 0$（彻底阻断背景噪声累加）。由此直接写出当前帧的 4 个宏观接触几何不变量：
- **接触面积分数**：$A_c = \frac{1}{A_{\text{tot}}}\sum_{i=1}^{104} w_i$
- **解析压力中心（CoP）**：$\bar{x}_c = \frac{\sum_i w_i x_i}{\sum_i w_i + 10^{-6}}, \qquad \bar{y}_c = \frac{\sum_i w_i y_i}{\sum_i w_i + 10^{-6}}$
- **接触斑散布半径**：$R_c = \sqrt{\frac{\sum_i w_i \big((x_i - \bar{x}_c)^2 + (y_i - \bar{y}_c)^2\big)}{\sum_i w_i + 10^{-6}} + 10^{-6}}$

### 3.3 8 维连续空间几何模态与 31 维局部本构通道积分
构造 8 组空间加权积分模态 $\mathbf{M}_{\text{basis}} \in \mathbb{R}^{8 \times 104}$：

$$\mathbf{M}_{\text{basis}, i} = \frac{1}{A_{\text{tot}}} \Big[\underbrace{w_i}_{\text{接触零阶矩}},\; \underbrace{w_i b_i}_{\text{固支壁硬化矩}},\; \underbrace{w_i x_i,\; w_i y_i}_{\text{接触一阶力臂矩}},\; \underbrace{w_i x_i^2,\; w_i y_i^2,\; w_i x_i y_i}_{\text{接触二阶分布矩}},\; \underbrace{a_i}_{\text{全垫远场弹性积分}}\Big]^T \tag{4}$$

![图 2 16×8 有效硅胶网格、固支边界拉普拉斯模板与 8 维连续空间几何模态](/img/tactile-gripper-force-continuum-model/01_mesh_dirichlet_and_8_modes.png)

> **图 2 离散有效网格（$N_e = 104$）、固支边界拉普拉斯算子与 8 维空间几何模态实测分布**：**(a)** $16 \times 8$ 宏观网格内的硅胶面积覆盖率 $a_i$（筛选 $a_i > 0.05$ 得 104 个梯形有效单元，其余 24 格为固支金属壳体）；**(b)–(c)** 式 (2) 8 邻域双线性固支拉普拉斯模板 $\mathbf{L}_{\text{Dir}}$ 及由此导出的固支壁暴露度 $b_i$（窄顶尖端与外周固支边缘自然呈现 Saint-Venant 边界硬化层）；**右侧 ($M_1 \sim M_8$)** 为同一实测受压帧上的 8 组空间加权积分模态 $\mathbf{M}_{\text{basis}} \in \mathbb{R}^{8 \times 104}$。

在每个单元上构造 **31 维局部物理本构通道** $\mathbf{C}_i \in \mathbb{R}^{31}$：
1. **基础运动学与弹性恢复（9 项）**：$u_i,\; v_i,\; (\mathbf{L}_{\text{Dir}}u)_i,\; (\mathbf{L}_{\text{Dir}}v)_i,\; m_i,\; [\text{div}_i]_+,\; [\text{div}_i]_-,\; \text{curl}_i,\; \gamma_i$；
2. **光度法向压缩代理（6 项）**：$\Delta I_i,\; |\Delta I|_i,\; [r_i]_+,\; [r_i]_-,\; |r|_i,\; c_{6,i}$；
3. **赫兹 $3/2$ 次幂硬化与法向-切向摩擦耦合（7 项）**：$\gamma_i^{3/2},\; |r|_i^{3/2},\; u_i |r|_i,\; v_i |r|_i,\; u_i \gamma_i,\; v_i \gamma_i,\; \text{curl}_i |r|_i$；
4. **加载/卸载双向非对称粘弹性率项（9 项）**：$\dot{u}_i,\; \dot{v}_i,\; \dot{\text{div}}_i,\; \dot{\text{curl}}_i,\; [\dot{\gamma}_i]_+,\; [\dot{\gamma}_i]_-,\; [\dot{|r|}_i]_+,\; [\dot{|r|}_i]_-,\; \dot{r}_i$（其中 $[\cdot]_+$ 与 $[\cdot]_-$ 分离加载段与回弹卸载段的不同粘弹切线模量，消除快速卸载过冲）。

将 31 维本构通道与 8 维空间几何模态做内积积分，得到 $31 \times 8 = 248$ 个空间物理积分量 $\mathcal{I} = \mathbf{C} \mathbf{M}_{\text{basis}}^T$。

### 3.4 第一阶段（三轴力 $\hat{\mathbf{F}}$）与第二阶段（三轴力矩 $\hat{\mathbf{T}}$）闭式方程
- **第一阶段力特征向量 $\boldsymbol{\Phi}_F \in \mathbb{R}^{428}$**：
  取 15 个核心零阶矩 $\mathbf{c}_0 \in \mathbb{R}^{15}$（对应 $u, v, m, [\text{div}]_\pm, \text{curl}, \gamma, |\Delta I|, [r]_\pm, |r|, [\dot{\gamma}]_\pm, [\dot{|r|}]_\pm$ 的接触零阶积分），拼入 Gent-Lindley 不可压缩橡胶形状因子耦合项（$A_c \mathbf{c}_0,\; R_c \mathbf{c}_0,\; \bar{x}_c \mathbf{c}_0,\; \bar{y}_c \mathbf{c}_0$，共 $60$ 维）以及核心零阶量的有界成对耦合 $c_{0,p}\tanh(2 c_{0,q})$（$p \le q$，共 $120$ 维），总维度 $248 + 60 + 120 = 428$：

  $$\hat{\mathbf{F}} = \begin{bmatrix} \hat{F}_x \\ \hat{F}_y \\ \hat{F}_z \end{bmatrix} = \mathbf{W}_F \, \boldsymbol{\Phi}_F, \qquad \mathbf{W}_F \in \mathbb{R}^{3 \times 428} \text{（1,284 个参数）} \tag{5}$$

- **第二阶段刚体杠杆 + 分布力偶特征向量 $\boldsymbol{\Phi}_T \in \mathbb{R}^{442}$**：
  将第一阶段解出的三轴合力 $\hat{\mathbf{F}}$ 与解析压力中心 $(\bar{x}_c, \bar{y}_c)$ 代入刚体杠杆基 $\mathbf{g}_{\text{rigid}}(\hat{\mathbf{F}}, \bar{x}_c, \bar{y}_c) \in \mathbb{R}^{14}$：

  $$\mathbf{g}_{\text{rigid}} = \big[\hat{F}_z,\; \bar{x}_c \hat{F}_z,\; \bar{y}_c \hat{F}_z,\; \bar{x}_c^2 \hat{F}_z,\; \bar{y}_c^2 \hat{F}_z,\; \bar{x}_c \bar{y}_c \hat{F}_z,\; \hat{F}_x,\; \bar{x}_c \hat{F}_x,\; \bar{y}_c \hat{F}_x,\; \hat{F}_y,\; \bar{x}_c \hat{F}_y,\; \bar{y}_c \hat{F}_y,\; A_c \hat{F}_z,\; R_c \hat{F}_z\big]^T$$

  与接触斑分布力偶项 $\boldsymbol{\Phi}_F$ 拼接得到 $14 + 428 = 442$ 维向量，直接映射出三轴力矩：

  $$\hat{\mathbf{T}} = \begin{bmatrix} \hat{T}_x \\ \hat{T}_y \\ \hat{T}_z \end{bmatrix} = \mathbf{W}_T \, \begin{bmatrix} \mathbf{g}_{\text{rigid}} \\ \boldsymbol{\Phi}_F \end{bmatrix}, \qquad \mathbf{W}_T \in \mathbb{R}^{3 \times 442} \text{（1,326 个参数）} \tag{6}$$

由于所有特征均满足零变形齐次性 $\boldsymbol{\Phi}_F(\mathbf{0}) = \mathbf{0} \implies \hat{\mathbf{F}}(\mathbf{0}) = \mathbf{0} \implies \hat{\mathbf{T}}(\mathbf{0}) = \mathbf{0}$，**空载且无超出死区噪声时六轴输出恒为严格物理零点**。

![图 3 方法 ② 连续介质解析模态积分与两阶段刚体杠杆算法总览](/img/tactile-gripper-force-continuum-model/01_two_stage_architecture.png)

> **图 3 方法 ② 两阶段“先力后矩”纯数学解算数据流总览**：前端双帧特征经 $2 \times 2$ 汇聚、面积覆盖率还原与死区截断后，分为 **31 维局部本构通道流 $\mathbf{C}$** 与 **无参 Hill 接触几何门控流 $\mathbf{M}_{\text{basis}}$**；第一阶段通过模态积分与 Gent-Lindley 形状因子耦合由 $\mathbf{W}_F \in \mathbb{R}^{3 \times 428}$ 闭式解出三轴力 $\hat{\mathbf{F}}$，第二阶段将 $\hat{\mathbf{F}}$ 与解析压力中心 $(\bar{x}_c, \bar{y}_c)$ 代入牛顿-欧拉刚体杠杆基 $\mathbf{g}_{\text{rigid}}$ 并融合分布力偶项，由 $\mathbf{W}_T \in \mathbb{R}^{3 \times 442}$ 解出三轴力矩 $\hat{\mathbf{T}}$（总参数 `10.20 KB`，单帧约 `2.6 万` 次乘加）。

---

## 4. 离线闭式数学规划求解与在线推理流程

### 4.1 离线标定（Tikhonov 正则化正定线性规划，无需 GPU）
两个阶段的权重矩阵 $\mathbf{W}_F, \mathbf{W}_T$ 均具有严格全局凸二次目标函数。以任意单阶段特征矩阵 $\mathbf{X}_{\text{tr}} \in \mathbb{R}^{N \times D}$ 与真值 $\mathbf{Y}_{\text{tr}} \in \mathbb{R}^{N \times 3}$ 为例：
1. 计算训练集各列均方根尺度 $s_d = \max\!\big(\sqrt{\frac{1}{N}\sum_{n=1}^N X_{n,d}^2},\; 10^{-5}\big)$，令 $\mathbf{Z}_{\text{tr}} = \mathbf{X}_{\text{tr}} \operatorname{diag}(\mathbf{s})^{-1}$；
2. 一次矩阵乘法构建对称半正定 Gram 矩阵 $\mathbf{G} = \frac{1}{N}\mathbf{Z}_{\text{tr}}^T \mathbf{Z}_{\text{tr}} \in \mathbb{R}^{D \times D}$（$D \le 442$，内存不足 $1.6\text{ MB}$）与右端项 $\mathbf{R} = \frac{1}{N}\mathbf{Z}_{\text{tr}}^T \mathbf{Y}_{\text{tr}}$；
3. 对每个轴在验证集上从候选正则化网格 $\lambda \in \{10^{-5}, 5\times 10^{-5}, 2\times 10^{-4}, 10^{-3}, 5\times 10^{-3}, 2\times 10^{-2}, 8\times 10^{-2}, 0.3\}$ 中通过 Cholesky 分解求解 $(\mathbf{G} + \lambda \mathbf{I})\tilde{\mathbf{w}}_j = \mathbf{R}_{:,j}$，选出验证误差最小的一组，并将列尺度直接折叠回最终权重：
   $$w_{j, d}^* = \frac{\tilde{w}_{j, d}}{s_d} \tag{7}$$
   折叠后，在线推理仅保存两张极小浮点数组 `W_F[3][428]` 与 `W_T[3][442]`（合计 **2,610 个 `float32` = `10.20 KB`**）。

### 4.2 在线单帧执行伪代码（可直接移植 C / 嵌入式 MCU）
```python
def infer_single_frame_continuum(cur_13x32x16, prev_13x32x16, mesh_const, W_F, W_T):
    # 1. 32x16 -> 16x8 2x2均值汇聚，提取 104 个有效单元并执行公式(1)死区去噪
    # 2. 按公式(3)计算接触门控权重 w_i 及接触面积 Ac、压力中心 (xc, yc)、散布半径 Rc
    # 3. 构造 8x104 几何模态 M_basis 与 31x104 物理通道 C，求矩阵乘 I = C @ M_basis.T (248维)
    # 4. 拼接形状因子交叉项得 Phi_F (428维)，一次点积得三轴力：
    F_hat = W_F @ Phi_F                           # [Fx, Fy, Fz], 1284 次乘加
    # 5. 代入刚体杠杆项 g_rigid(F_hat, xc, yc) 得 Phi_T (442维)，一次点积得三轴力矩：
    T_hat = W_T @ np.concatenate([g_rigid, Phi_F]) # [Tx, Ty, Tz], 1326 次乘加
    return np.concatenate([F_hat, T_hat])
```

---

## 5. `MTGB012648003` 实测性能指标与适用场景

在 `MTGB012648003` 上按仓库标准划分（8 场正常会话 $21,092$ 帧标定，`143016` 验证选 $\lambda$，`143308` 测试，外加发布后新录的两场全新盲测 `165256 + 170300` 及单场 `100756` 冷标定测试）的实测指标如下：

| 评测切片（样本数） | `Fx` $R^2$ | `Fy` $R^2$ | `Fz` $R^2$ | `Tx` $R^2$ | `Ty` $R^2$ | `Tz` $R^2$ | 六轴平均 $R^2$ | `Fz` RMSE | 空载 `Fz` 零漂 |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **验证场 `143016`** ($n=2,076$) | 0.9614 | 0.9304 | 0.9313 | 0.9174 | 0.9514 | 0.8984 | **0.9317** | 2.040 N | −0.043 N |
| **独立测试场 `143308`** ($n=729$) | 0.8584 | 0.8772 | **0.9624** | 0.8993 | 0.8450 | 0.7535 | **0.8660** | **1.260 N** | −0.075 N |
| **常规留出合并** ($n=2,805$) | **0.9592** | **0.9255** | **0.9380** | **0.9150** | **0.9485** | **0.8924** | **0.9298** | 1.869 N | **−0.052 N** |
| **全新盲测集 `1652+1703`** ($n=481$) | **0.9543** | 0.8884 | **0.9145** | **0.9643** | **0.9483** | 0.8802 | **0.9250** | 2.930 N | −0.363 N |
| **单场 3.5 分钟冷标定 → 其余 9 场未见** ($n=20,881$) | 0.8365 | 0.8053 | **0.8830** | 0.8574 | 0.8303 | 0.4341 | **0.7744** | — | — |
| **单场 3.5 分钟冷标定 → 全新盲测集** ($n=481$) | — | — | **0.9128** | — | — | — | **0.8253** | — | — |

![图 4 MTGB012648003 独立测试场波形跟踪、刚体杠杆验证与少样本冷标定外推表现](/img/tactile-gripper-force-continuum-model/01_validation_and_fewshot.png)

> **图 4 `MTGB012648003` 实测跟踪与外推验证**：**(a)–(c)** 独立测试场 `143308`（$n=729$）连续加载/快速卸载过程中的三轴力与横滚/俯仰力矩跟踪波形（空载段稳零干净，快速卸载无粘弹过冲）；**(d)** 留出集（$n=2,805$）上牛顿-欧拉纯刚体杠杆项预测与实测力矩 $T_x, T_y$ 的线性吻合关系；**(e)** 各评测切片及仅用 1 场 3.5 分钟数据冷标定外推未见会话时的稳健性对比。

### 工程选型优缺点总结
- **核心优势**：
  1. **极致轻量与完全白盒可解释**：仅 `10.2 KB` 权重表、约 2.6 万次乘加，可在无操作系统/无推理引擎的单片机（STM32 / DSP）上用几十行 C 代码直接运行，同时实时副产接触面积 $A_c$ 与物理压力中心 $(\bar{x}_c, \bar{y}_c)$；
  2. **少样本跨工况外推稳健**：由于空间上约束在 8 个连续几何模态上，哪怕只采集 1 场 3.5 分钟数据（部分硅胶边角未被按到），未按压区域也能自动继承连续刚度规律，在未见盲测集上法向力 $F_z$ 依然稳定在 `0.913` 以上；
  3. **空载零点干净**：常规留出集空载静止偏移仅 `−0.052 N`。
- **物理局限**：
  - 将 104 个阵列单元压缩为 8 个光滑空间模态后，无法拟合硅胶垫局部微小的胶厚不均与局部 LED 照明不对称，因此在多场充足数据下的上限（留出集 `0.930`）低于保留全部 104 格独立系数的**方法 ③（`0.950`）**以及带自适应多层空间门控的**现役 `ForceNet`（`0.968`）**，尤其在毫牛·米级微弱绕 $Z$ 扭转力矩 $T_z$ 上表现较弱。
