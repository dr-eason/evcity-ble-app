<template>
  <!-- AC06 充电主控页的 7 套非经典皮肤设计：
       - cockpit：220px 动态 SVG 圆环能量表盘 + 三相横向进度光条 + 快捷调流翼卡
       - nordic ：瑞士大字报核心看板 + 渐进式折叠详情抽屉
       - matrix ：全量工业遥测矩阵表 + 工程师 4 枚一键直达调参芯片
       - prism  ：中央液态流光能量球 + 三视窗快切胶囊舞台（核心能量 / 三相光柱 / 网络预约）
       - retro  ：内凹点阵数码液晶大屏 + 3D 微凸双联机械开关 + 三相刻度表尺
       - bento  ：非对称 Bento 魔方屏（左上大功率主磁贴 + 右叠电量/时长 + 三相立柱方块）
       - elder  ：特大字高对比极简主屏 + 巨型启停按钮 + 一键展开详细电参数 -->

  <!-- ================= 1. 超跑座舱（cockpit） ================= -->
  <section v-if="layout === 'cockpit'" class="body ck-charge">
    <div class="ck-dial-stage">
      <div class="ck-dial-box">
        <svg class="ck-dial-svg" viewBox="0 0 220 220" aria-hidden="true">
          <defs>
            <linearGradient id="ckArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style="stop-color: var(--info)"/>
              <stop offset="55%" style="stop-color: var(--accent-text)"/>
              <stop offset="100%" style="stop-color: var(--accent)"/>
            </linearGradient>
          </defs>
          <circle cx="110" cy="110" r="92" fill="none" stroke="var(--surface-2)" stroke-width="12"
                  stroke-dasharray="433 578" stroke-dashoffset="0" stroke-linecap="round" transform="rotate(135 110 110)"/>
          <circle cx="110" cy="110" r="92" fill="none" stroke="url(#ckArcGrad)" stroke-width="12"
                  :stroke-dasharray="arcDash" stroke-dashoffset="0" stroke-linecap="round" transform="rotate(135 110 110)"/>
        </svg>
        <div class="ck-dial-center">
          <span class="fault ck-fault" :class="{ on: faultText }">{{ faultText ? t(faultText) : t('无故障') }}</span>
          <strong class="ck-state">{{ t(stateText) }}</strong>
          <b class="ck-power" dir="ltr">{{ power }}</b>
          <small class="ck-dur" dir="ltr">{{ duration }}</small>
        </div>
      </div>

      <div class="ck-wing-row">
        <div class="ck-wing">
          <small>{{ t('电量') }}</small>
          <strong dir="ltr">{{ energy }}</strong>
        </div>
        <button type="button" class="ck-wing ck-wing-btn" @click="$emit('open-imax')">
          <small>{{ t('最大电流') }}</small>
          <strong dir="ltr">{{ imax }} A <span>›</span></strong>
        </button>
      </div>
    </div>

    <div class="pair ck-actions">
      <button class="go" :disabled="toggleOff.start" @click="$emit('start')">{{ t('启动') }}</button>
      <button class="ghost" :disabled="stopBtn.disabled || toggleOff.stop" @click="$emit('stop')">
        {{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template>
      </button>
    </div>
    <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>

    <div class="card ck-phases">
      <div v-for="(name, i) in phases" :key="name" class="ck-phase-row">
        <b class="ck-phase-tag">{{ name }}</b>
        <div class="ck-phase-bars">
          <div class="ck-bar-line">
            <span dir="ltr">{{ volts[i] }} V</span>
            <i><em :style="{ width: metricBarPercent(volts[i], 260) + '%' }"></em></i>
          </div>
          <div class="ck-bar-line amp">
            <span dir="ltr">{{ amps[i] }} A</span>
            <i><em :style="{ width: metricBarPercent(amps[i], Number(imax) || 32) + '%' }"></em></i>
          </div>
        </div>
      </div>
    </div>

    <div class="ck-quick-grid">
      <button type="button" class="card ck-chip-card" @click="$emit('go-sched')">
        <small>{{ t('预约充电') }}</small>
        <strong>{{ schedLabel }}</strong>
      </button>
      <div class="card ck-chip-card">
        <small>{{ lteHome ? t('4G 网络') : t('已配置热点') }}</small>
        <strong>{{ lteHome ? (lteHome.oper || '--') : t(wifiSaved) }}</strong>
        <span class="ocpp" :class="ocppKind">{{ t(ocppText) }}</span>
      </div>
    </div>

    <div class="clockbox">
      <small>{{ t('系统时间') }}</small>
      <b>{{ t(clock) }}</b>
    </div>
    <p v-if="note" class="note">{{ t(note) }}</p>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
    <p class="appver" @click="$emit('check-update')">
      {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
    </p>
  </section>

  <!-- ================= 2. 极简触控（nordic） ================= -->
  <section v-else-if="layout === 'nordic'" class="body nd-charge">
    <div class="card nd-poster">
      <div class="nd-poster-top">
        <span class="fault" :class="{ on: faultText }">{{ faultText ? t(faultText) : t('无故障') }}</span>
        <span class="nd-clock" dir="ltr">{{ t(clock) }}</span>
      </div>
      <p class="nd-hero-state">{{ t(stateText) }}</p>
      <div class="nd-kpi-strip">
        <div><small>{{ t('充电功率') }}</small><strong dir="ltr">{{ power }}</strong></div>
        <div><small>{{ t('电量') }}</small><strong dir="ltr">{{ energy }}</strong></div>
        <div><small>{{ t('已充电') }}</small><strong dir="ltr">{{ duration }}</strong></div>
      </div>
    </div>

    <div class="pair nd-cta-pair">
      <button class="go" :disabled="toggleOff.start" @click="$emit('start')">{{ t('启动') }}</button>
      <button class="ghost" :disabled="stopBtn.disabled || toggleOff.stop" @click="$emit('stop')">
        {{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template>
      </button>
    </div>
    <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>

    <div class="card nd-fold">
      <button type="button" class="nd-fold-head" :aria-expanded="showPhases ? 'true' : 'false'" @click="showPhases = !showPhases">
        <span>
          <strong>{{ t('三相电参数') }}</strong>
          <small dir="ltr">L1 {{ volts[0] }}V · {{ amps[0] }}A</small>
        </span>
        <em class="nd-chevron" :class="{ open: showPhases }">⌄</em>
      </button>
      <div v-if="showPhases" class="grid nd-fold-body">
        <div v-for="(name, i) in phases" :key="name" class="cell">
          <b>{{ name }}</b><strong>{{ volts[i] }}</strong><small>V</small><strong>{{ amps[i] }}</strong><small>A</small>
        </div>
      </div>
    </div>

    <div class="card nd-fold">
      <button type="button" class="nd-fold-head" :aria-expanded="showNet ? 'true' : 'false'" @click="showNet = !showNet">
        <span>
          <strong>{{ t('网络与平台') }}</strong>
          <small>{{ t(ocppText) }} · {{ schedLabel }}</small>
        </span>
        <em class="nd-chevron" :class="{ open: showNet }">⌄</em>
      </button>
      <div v-if="showNet" class="nd-fold-list">
        <div class="nd-kv"><small>{{ lteHome ? t('4G 网络') : t('已配置热点') }}</small><b>{{ lteHome ? (lteHome.oper || '--') : t(wifiSaved) }}</b></div>
        <div class="nd-kv"><small>WiFi / 4G</small><b>{{ lteHome ? lteHomeLine : t(wifi) }}</b></div>
        <div class="nd-kv"><small>OCPP</small><span class="ocpp" :class="ocppKind">{{ t(ocppText) }}</span></div>
        <button type="button" class="nd-inline-link" @click="$emit('go-sched')">
          <span>{{ t('预约充电') }}</span><em>{{ schedLabel }} ›</em>
        </button>
      </div>
    </div>

    <p v-if="note" class="note">{{ t(note) }}</p>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
    <p class="appver" @click="$emit('check-update')">
      {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
    </p>
  </section>

  <!-- ================= 3. 小清新（fresh）：晨露呼吸水滴环 + 三视窗微风舞台 ================= -->
  <section v-else-if="layout === 'fresh'" class="body pr-charge">
    <div class="pr-stage-pills" role="tablist">
      <button type="button" class="pr-stage-pill" :class="{ on: prismPane === 'orb' }" @click="prismPane = 'orb'">{{ t('核心能量') }}</button>
      <button type="button" class="pr-stage-pill" :class="{ on: prismPane === 'phase' }" @click="prismPane = 'phase'">{{ t('三相电参数') }}</button>
      <button type="button" class="pr-stage-pill" :class="{ on: prismPane === 'net' }" @click="prismPane = 'net'">{{ t('网络与平台') }}</button>
    </div>

    <!-- 视窗 1：中央液态能量球 -->
    <div v-if="prismPane === 'orb'" class="card pr-orb-card">
      <div class="pr-orb-shell">
        <div class="pr-orb-fill" :style="{ height: Math.max(18, Math.round(dialRatio * 100)) + '%' }"></div>
        <div class="pr-orb-content">
          <span class="fault" :class="{ on: faultText }">{{ faultText ? t(faultText) : t('无故障') }}</span>
          <strong>{{ t(stateText) }}</strong>
          <b dir="ltr">{{ power }}</b>
        </div>
      </div>
      <div class="pr-orb-metrics">
        <div><small>{{ t('电量') }}</small><strong dir="ltr">{{ energy }}</strong></div>
        <div><small>{{ t('已充电') }}</small><strong dir="ltr">{{ duration }}</strong></div>
        <div role="button" tabindex="0" @click="$emit('open-imax')"><small>{{ t('最大电流') }}</small><strong dir="ltr">{{ imax }}A ›</strong></div>
      </div>
    </div>

    <!-- 视窗 2：三相水晶光柱 -->
    <div v-else-if="prismPane === 'phase'" class="card pr-phase-card">
      <div class="pr-pillars">
        <div v-for="(name, i) in phases" :key="name" class="pr-pillar">
          <div class="pr-pillar-bar">
            <i :style="{ height: Math.max(12, metricBarPercent(amps[i], Number(imax) || 32)) + '%' }"></i>
          </div>
          <strong>{{ name }}</strong>
          <b dir="ltr">{{ volts[i] }} V</b>
          <small dir="ltr">{{ amps[i] }} A</small>
        </div>
      </div>
    </div>

    <!-- 视窗 3：网络与预约空间卡 -->
    <div v-else class="card pr-net-card">
      <div class="nd-kv"><small>{{ t('系统时间') }}</small><b dir="ltr">{{ t(clock) }}</b></div>
      <div class="nd-kv"><small>{{ lteHome ? t('4G 网络') : t('已配置热点') }}</small><b>{{ lteHome ? (lteHome.oper || '--') : t(wifiSaved) }}</b></div>
      <div class="nd-kv"><small>OCPP</small><span class="ocpp" :class="ocppKind">{{ t(ocppText) }}</span></div>
      <button type="button" class="nd-inline-link" @click="$emit('go-sched')">
        <span>{{ t('预约充电') }}</span><em>{{ schedLabel }} ›</em>
      </button>
    </div>

    <div class="pair">
      <button class="go" :disabled="toggleOff.start" @click="$emit('start')">{{ t('启动') }}</button>
      <button class="ghost" :disabled="stopBtn.disabled || toggleOff.stop" @click="$emit('stop')">
        {{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template>
      </button>
    </div>
    <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>
    <p v-if="note" class="note">{{ t(note) }}</p>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
    <p class="appver" @click="$emit('check-update')">
      {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
    </p>
  </section>

  <!-- ================= 4. 机械拟物（retro）：内凹液晶屏 + 3D 机械按键 ================= -->
  <section v-else-if="layout === 'retro'" class="body rt-charge">
    <div class="rt-lcd-screen">
      <div class="rt-lcd-top">
        <span class="rt-lcd-tag" dir="ltr">AC Charger // {{ fw }}</span>
        <span class="rt-lcd-fault" :class="{ bad: faultText }">{{ faultText ? t(faultText) : t('无故障') }}</span>
      </div>
      <strong class="rt-lcd-state">{{ t(stateText) }}</strong>
      <div class="rt-lcd-digits" dir="ltr">
        <div><small>POWER</small><b>{{ power }}</b></div>
        <div><small>ENERGY</small><b>{{ energy }}</b></div>
      </div>
      <div class="rt-lcd-foot" dir="ltr">
        <span>TIME {{ duration }}</span>
        <span>MAX {{ imax }}A</span>
        <span>{{ t(clock) }}</span>
      </div>
    </div>

    <div class="pair rt-mech-pair">
      <button class="go rt-mech-go" :disabled="toggleOff.start" @click="$emit('start')">● {{ t('启动') }}</button>
      <button class="ghost rt-mech-stop" :disabled="stopBtn.disabled || toggleOff.stop" @click="$emit('stop')">
        ■ {{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template>
      </button>
    </div>
    <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>

    <div class="card rt-gauge-bank">
      <div v-for="(name, i) in phases" :key="name" class="rt-scale-row">
        <b class="rt-scale-lbl">{{ name }}</b>
        <div class="rt-scale-track">
          <i :style="{ width: metricBarPercent(volts[i], 260) + '%' }"></i>
        </div>
        <span dir="ltr">{{ volts[i] }}V / {{ amps[i] }}A</span>
      </div>
    </div>

    <div class="ck-quick-grid">
      <button type="button" class="card rt-plate-btn" @click="$emit('go-sched')">
        <small>{{ t('预约充电') }}</small>
        <strong>{{ schedLabel }}</strong>
      </button>
      <button type="button" class="card rt-plate-btn" @click="$emit('open-imax')">
        <small>{{ t('最大电流') }}</small>
        <strong dir="ltr">{{ imax }} A ›</strong>
      </button>
    </div>

    <p v-if="note" class="note">{{ t(note) }}</p>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
    <p class="appver" @click="$emit('check-update')">
      {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
    </p>
  </section>

  <!-- ================= 5. 萌趣可爱（cute）：软糖云朵甜心魔方屏 ================= -->
  <section v-else-if="layout === 'cute'" class="body bt-charge">
    <div class="bt-hero-grid">
      <div class="card bt-main-tile">
        <span class="fault" :class="{ on: faultText }">✦ {{ faultText ? t(faultText) : t('无故障') }}</span>
        <strong class="bt-state">{{ t(stateText) }}</strong>
        <b class="bt-kw" dir="ltr">⚡ {{ power }}</b>
        <small>{{ t('充电功率') }}</small>
      </div>
      <div class="bt-sub-col">
        <div class="card bt-sub-tile">
          <small>♥ {{ t('电量') }}</small>
          <strong dir="ltr">{{ energy }}</strong>
        </div>
        <div class="card bt-sub-tile">
          <small>✦ {{ t('已充电') }}</small>
          <strong dir="ltr">{{ duration }}</strong>
        </div>
      </div>
    </div>

    <div class="pair">
      <button class="go" :disabled="toggleOff.start" @click="$emit('start')">{{ t('启动') }}</button>
      <button class="ghost" :disabled="stopBtn.disabled || toggleOff.stop" @click="$emit('stop')">
        {{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template>
      </button>
    </div>
    <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>

    <div class="bt-phase-trio">
      <div v-for="(name, i) in phases" :key="name" class="card bt-phase-box">
        <b>{{ name }}</b>
        <strong dir="ltr">{{ volts[i] }}<small>V</small></strong>
        <span dir="ltr">{{ amps[i] }} A</span>
      </div>
    </div>

    <div class="ck-quick-grid">
      <button type="button" class="card ck-chip-card" @click="$emit('go-sched')">
        <small>{{ t('预约充电') }}</small>
        <strong>{{ schedLabel }}</strong>
      </button>
      <button type="button" class="card ck-chip-card" @click="$emit('open-imax')">
        <small>{{ t('最大电流') }}</small>
        <strong dir="ltr">{{ imax }} A ›</strong>
      </button>
    </div>

    <p v-if="note" class="note">{{ t(note) }}</p>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
    <p class="appver" @click="$emit('check-update')">
      {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
    </p>
  </section>

  <!-- ================= 6. 商务稳重（biz）：行政级严谨总览矩阵 ================= -->
  <section v-else-if="layout === 'biz'" class="body bz-charge">
    <div class="card bz-hero-card">
      <div class="bz-hero-head">
        <div>
          <small class="bz-eyebrow" dir="ltr">EXECUTIVE TELEMETRY · {{ fw }}</small>
          <strong class="bz-state">{{ t(stateText) }}</strong>
        </div>
        <span class="fault" :class="{ on: faultText }">{{ faultText ? t(faultText) : t('无故障') }}</span>
      </div>
      <div class="bz-kpi-grid">
        <div class="bz-kpi">
          <small>{{ t('充电功率') }}</small>
          <b class="accent" dir="ltr">{{ power }}</b>
        </div>
        <div class="bz-kpi">
          <small>{{ t('电量') }}</small>
          <b dir="ltr">{{ energy }}</b>
        </div>
        <div class="bz-kpi">
          <small>{{ t('已充电') }}</small>
          <b dir="ltr">{{ duration }}</b>
        </div>
        <div class="bz-kpi link" role="button" tabindex="0" @click="$emit('open-imax')">
          <small>{{ t('最大电流') }}</small>
          <b dir="ltr">{{ imax }} A ›</b>
        </div>
      </div>
    </div>

    <div class="pair">
      <button class="go" :disabled="toggleOff.start" @click="$emit('start')">{{ t('启动') }}</button>
      <button class="ghost" :disabled="stopBtn.disabled || toggleOff.stop" @click="$emit('stop')">
        {{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template>
      </button>
    </div>
    <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>

    <div class="card bz-phase-table">
      <div v-for="(name, i) in phases" :key="name" class="bz-phase-col">
        <small>{{ name }}</small>
        <strong dir="ltr">{{ volts[i] }} V</strong>
        <span dir="ltr">{{ amps[i] }} A</span>
      </div>
    </div>

    <div class="card bz-meta-card">
      <div class="nd-kv"><small>{{ t('预约充电') }}</small><b role="button" tabindex="0" @click="$emit('go-sched')">{{ schedLabel }} ›</b></div>
      <div class="nd-kv"><small>{{ lteHome ? t('4G 网络') : t('已配置热点') }}</small><b>{{ lteHome ? (lteHome.oper || '--') : t(wifiSaved) }}</b></div>
      <div class="nd-kv"><small>OCPP</small><span class="ocpp" :class="ocppKind">{{ t(ocppText) }}</span></div>
      <div class="nd-kv"><small>{{ t('系统时间') }}</small><b dir="ltr">{{ t(clock) }}</b></div>
    </div>

    <p v-if="note" class="note">{{ t(note) }}</p>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
    <p class="appver" @click="$emit('check-update')">
      {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
    </p>
  </section>

  <!-- ================= 7. 极客矩阵（matrix） ================= -->
  <section v-else class="body mx-charge">
    <div class="card mx-console-head">
      <div class="mx-status-line">
        <span class="mx-tag live" dir="ltr">[AC Charger::LIVE]</span>
        <span class="fault" :class="{ on: faultText }">{{ faultText ? t(faultText) : t('无故障') }}</span>
      </div>
      <div class="mx-main-readout">
        <strong class="mx-big-state">{{ t(stateText) }}</strong>
        <b class="mx-big-kw" dir="ltr">{{ power }}</b>
      </div>
      <div class="mx-meta-strip">
        <span>{{ t('已充电') }}: <b dir="ltr">{{ duration }}</b></span>
        <span>{{ t('电量') }}: <b dir="ltr">{{ energy }}</b></span>
      </div>
    </div>

    <div class="pair mx-actions">
      <button class="go" :disabled="toggleOff.start" @click="$emit('start')">{{ t('启动') }}</button>
      <button class="ghost" :disabled="stopBtn.disabled || toggleOff.stop" @click="$emit('stop')">
        {{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template>
      </button>
    </div>
    <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>

    <div class="card mx-table">
      <div class="mx-tr mx-th" dir="ltr">
        <span>CH</span><span>VOLT</span><span>CURR</span><span>LOAD</span>
      </div>
      <div v-for="(name, i) in phases" :key="name" class="mx-tr" dir="ltr">
        <b>{{ name }}</b>
        <span>{{ volts[i] }} V</span>
        <span>{{ amps[i] }} A</span>
        <em>{{ phaseKwText(volts[i], amps[i]) }}</em>
      </div>
    </div>

    <p class="label">{{ t('快捷调参') }}</p>
    <div class="mx-shortcuts">
      <button type="button" class="card mx-chip" @click="$emit('open-imax')">
        <small>{{ t('最大电流') }}</small>
        <b dir="ltr">{{ imax }} A ▸</b>
      </button>
      <button type="button" class="card mx-chip" @click="$emit('open-phase')">
        <small>{{ t('相位') }}</small>
        <b dir="ltr">{{ phaseBrief && phaseBrief !== '›' ? phaseBrief + ' ▸' : '3P / 1P ▸' }}</b>
      </button>
      <button type="button" class="card mx-chip" @click="$emit('open-cfg')">
        <small>{{ t('保护设置') }}</small>
        <b>CP / V ▸</b>
      </button>
      <button type="button" class="card mx-chip" @click="$emit('open-ota')">
        <small>{{ t('固件升级') }}</small>
        <b dir="ltr">{{ fw }} ▸</b>
      </button>
    </div>

    <div class="card mx-net-box">
      <div class="mx-kv"><span>{{ t('系统时间') }}</span><b dir="ltr">{{ t(clock) }}</b></div>
      <div class="mx-kv"><span>{{ lteHome ? t('4G 网络') : t('已配置热点') }}</span><b>{{ lteHome ? (lteHome.oper || '--') : t(wifiSaved) }}</b></div>
      <div class="mx-kv"><span>OCPP</span><b class="ocpp" :class="ocppKind">{{ t(ocppText) }}</b></div>
      <div class="mx-kv" role="button" tabindex="0" @click="$emit('go-sched')"><span>{{ t('预约充电') }}</span><b>{{ schedLabel }} ▸</b></div>
    </div>

    <p v-if="note" class="note">{{ t(note) }}</p>
    <button class="text alone" @click="$emit('disconnect')">{{ t('断开蓝牙') }}</button>
    <p class="appver" @click="$emit('check-update')">
      {{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi>
    </p>
  </section>
</template>

<script setup>
import { computed, ref } from "vue";
import { metricBarPercent, phaseKwText, powerDialRatio } from "../skin.js";

const props = defineProps({
  layout: { type: String, required: true },
  stateText: { type: String, default: "" },
  faultText: { type: String, default: "" },
  duration: { type: String, default: "" },
  power: { type: String, default: "" },
  energy: { type: String, default: "" },
  phases: { type: Array, default: () => ["L1", "L2", "L3"] },
  volts: { type: Array, default: () => ["—", "—", "—"] },
  amps: { type: Array, default: () => ["—", "—", "—"] },
  imax: { type: [String, Number], default: "32" },
  fw: { type: String, default: "—" },
  phaseBrief: { type: String, default: "" },
  clock: { type: String, default: "" },
  toggleOff: { type: Object, required: true },
  stopBtn: { type: Object, required: true },
  lteHome: { type: Object, default: null },
  lteHomeLine: { type: String, default: "" },
  wifiSaved: { type: String, default: "" },
  wifi: { type: String, default: "" },
  ocppKind: { type: String, default: "off" },
  ocppText: { type: String, default: "" },
  schedLabel: { type: String, default: "" },
  note: { type: String, default: "" },
  appVersionShort: { type: String, default: "" },
  h5RevText: { type: String, default: "" },
  t: { type: Function, required: true },
});

defineEmits([
  "start", "stop", "go-sched", "disconnect", "check-update",
  "open-imax", "open-phase", "open-cfg", "open-ota",
]);

const dialRatio = computed(() => powerDialRatio(props.power, props.imax));
const arcDash = computed(() => `${Math.round(433.5 * dialRatio.value)} 578`);

const showPhases = ref(false);
const showNet = ref(false);
const prismPane = ref("orb");
const showElderDetail = ref(false);
</script>

<style>
/* ---- 超跑座舱 ---- */
.ck-dial-stage {
  display: flex; flex-direction: column; align-items: center; gap: 12px;
  padding: 16px 14px 14px; background: var(--surface); border: 1px solid var(--accent-border);
  border-radius: 26px; box-shadow: var(--shadow-hero);
}
.ck-dial-box { position: relative; width: 212px; height: 212px; display: flex; align-items: center; justify-content: center; }
.ck-dial-svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.ck-dial-center { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; padding: 0 20px; }
.ck-fault { align-self: center; font-size: 11px; padding: 3px 9px; }
.ck-state { font-size: 24px; font-weight: 850; color: var(--text); line-height: 1.15; }
.ck-power { font-size: 22px; font-weight: 800; color: var(--accent-text); font-variant-numeric: tabular-nums; }
.ck-dur { font-size: 13px; color: var(--text-3); font-variant-numeric: tabular-nums; }
.ck-wing-row { width: 100%; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.ck-wing { padding: 10px 12px; border-radius: 16px; background: var(--surface-2); border: 1px solid var(--border); text-align: center; }
.ck-wing small { display: block; font-size: 11px; color: var(--text-3); font-weight: 650; }
.ck-wing strong { display: block; margin-top: 3px; font-size: 16px; font-weight: 780; color: var(--text); font-variant-numeric: tabular-nums; }
.ck-wing-btn { cursor: pointer; border-color: var(--accent-border); }
.ck-wing-btn strong span { color: var(--accent-text); }

.ck-phases { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; }
.ck-phase-row { display: flex; align-items: center; gap: 12px; }
.ck-phase-tag {
  flex: none; width: 34px; height: 34px; border-radius: 50%;
  background: var(--accent-soft); color: var(--accent-text);
  display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800;
}
.ck-phase-bars { flex: 1; display: flex; flex-direction: column; gap: 5px; }
.ck-bar-line { display: flex; align-items: center; gap: 8px; font-size: 12px; font-variant-numeric: tabular-nums; }
.ck-bar-line span { width: 64px; flex: none; font-weight: 680; color: var(--text-2); }
.ck-bar-line i { flex: 1; height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; display: block; }
.ck-bar-line em { display: block; height: 100%; border-radius: 999px; background: var(--info); transition: width 0.25s ease; }
.ck-bar-line.amp em { background: var(--accent); }

.ck-quick-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.ck-chip-card { display: flex; flex-direction: column; gap: 4px; padding: 13px 14px; }
.ck-chip-card small { font-size: 11px; color: var(--accent-text); font-weight: 680; }
.ck-chip-card strong { font-size: 15px; color: var(--text); overflow-wrap: anywhere; }

/* ---- 极简触控 ---- */
.nd-poster { padding: 22px 20px; display: flex; flex-direction: column; gap: 14px; }
.nd-poster-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.nd-clock { font-size: 12px; color: var(--text-3); font-variant-numeric: tabular-nums; }
.nd-hero-state { margin: 2px 0; font-size: 44px; font-weight: 850; letter-spacing: -0.03em; line-height: 1.06; color: var(--text); }
.nd-kpi-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding-top: 12px; border-top: 1px solid var(--border-2); }
.nd-kpi-strip small { display: block; font-size: 12px; color: var(--text-3); }
.nd-kpi-strip strong { display: block; margin-top: 4px; font-size: 17px; font-weight: 800; color: var(--text); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.nd-fold { padding: 0; overflow: hidden; }
.nd-fold-head {
  width: 100%; padding: 16px 18px; border: 0; background: transparent;
  display: flex; justify-content: space-between; align-items: center; gap: 12px; text-align: start;
}
.nd-fold-head strong { display: block; font-size: 15px; font-weight: 720; color: var(--text); }
.nd-fold-head small { display: block; margin-top: 3px; font-size: 13px; color: var(--text-3); }
.nd-chevron { font-style: normal; font-size: 18px; color: var(--accent-text); transition: transform 0.18s ease; }
.nd-chevron.open { transform: rotate(180deg); }
.nd-fold-body { padding: 0 16px 16px; }
.nd-fold-list { padding: 0 18px 16px; display: flex; flex-direction: column; gap: 10px; border-top: 1px solid var(--border-2); padding-top: 12px; }
.nd-kv { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; }
.nd-kv small { color: var(--text-3); }
.nd-kv b { color: var(--text); font-weight: 650; text-align: end; }
.nd-inline-link {
  width: 100%; padding: 10px 12px; border-radius: 14px; border: 0; background: var(--surface-2);
  display: flex; justify-content: space-between; align-items: center; font-weight: 680; color: var(--text);
}
.nd-inline-link em { font-style: normal; color: var(--accent-text); }

/* ---- 流光玻璃 ---- */
.pr-stage-pills { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 4px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); }
.pr-stage-pill {
  padding: 9px 6px; border-radius: 999px; border: 0; background: transparent; color: var(--text-2);
  font-size: 13px; font-weight: 680; -webkit-tap-highlight-color: transparent;
}
.pr-stage-pill.on { background: var(--accent-grad); color: var(--on-accent); font-weight: 750; box-shadow: var(--accent-shadow); }
.pr-orb-card { display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 22px 16px; border-color: var(--accent-border); }
.pr-orb-shell {
  position: relative; width: 186px; height: 186px; border-radius: 50%; overflow: hidden;
  border: 2px solid var(--accent-border); background: var(--surface-2); box-shadow: var(--shadow-hero);
  display: flex; align-items: center; justify-content: center;
}
.pr-orb-fill {
  position: absolute; left: 0; right: 0; bottom: 0;
  background: var(--accent-grad); opacity: 0.32; transition: height 0.35s ease;
}
.pr-orb-content { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; padding: 0 12px; }
.pr-orb-content strong { font-size: 24px; font-weight: 850; color: var(--text); }
.pr-orb-content b { font-size: 22px; font-weight: 800; color: var(--accent-text); font-variant-numeric: tabular-nums; }
.pr-orb-metrics { width: 100%; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; text-align: center; }
.pr-orb-metrics div { padding: 10px 6px; border-radius: 16px; background: var(--surface-2); }
.pr-orb-metrics small { display: block; font-size: 11px; color: var(--text-3); }
.pr-orb-metrics strong { display: block; margin-top: 3px; font-size: 15px; font-weight: 780; color: var(--text); font-variant-numeric: tabular-nums; }
.pr-phase-card { padding: 22px 16px; }
.pr-pillars { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; text-align: center; }
.pr-pillar { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.pr-pillar-bar { width: 32px; height: 120px; border-radius: 999px; background: var(--surface-2); padding: 4px; display: flex; align-items: flex-end; }
.pr-pillar-bar i { width: 100%; border-radius: 999px; background: var(--accent-grad); transition: height 0.25s ease; }
.pr-pillar strong { font-size: 14px; color: var(--accent-text); }
.pr-pillar b { font-size: 14px; color: var(--text); font-variant-numeric: tabular-nums; }
.pr-pillar small { font-size: 12px; color: var(--text-3); font-variant-numeric: tabular-nums; }
.pr-net-card { display: flex; flex-direction: column; gap: 12px; padding: 18px; }

/* ---- 机械拟物 ---- */
.rt-lcd-screen {
  padding: 16px; border-radius: 10px; background: var(--surface-3);
  border: 1.5px solid var(--border); box-shadow: var(--shadow-hero); font-family: monospace;
  display: flex; flex-direction: column; gap: 10px;
}
.rt-lcd-top { display: flex; justify-content: space-between; align-items: center; font-size: 11px; }
.rt-lcd-fault { padding: 2px 7px; border-radius: 4px; background: var(--ok-soft); color: var(--ok); font-weight: 700; }
.rt-lcd-fault.bad { background: var(--danger-soft); color: var(--danger); }
.rt-lcd-state { font-size: 28px; font-weight: 850; color: var(--text); }
.rt-lcd-digits { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 10px; border-radius: 6px; background: var(--surface); border: 1px solid var(--border-2); }
.rt-lcd-digits small { display: block; font-size: 10px; color: var(--text-3); letter-spacing: 0.08em; }
.rt-lcd-digits b { display: block; margin-top: 2px; font-size: 20px; font-weight: 850; color: var(--accent-text); }
.rt-lcd-foot { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; font-size: 11px; color: var(--text-2); }
.rt-gauge-bank { display: flex; flex-direction: column; gap: 10px; padding: 14px; font-family: monospace; }
.rt-scale-row { display: flex; align-items: center; gap: 10px; font-size: 12px; }
.rt-scale-lbl { width: 24px; font-weight: 800; color: var(--accent-text); }
.rt-scale-track { flex: 1; height: 8px; border-radius: 3px; background: var(--surface-3); box-shadow: var(--shadow-hero); overflow: hidden; }
.rt-scale-track i { display: block; height: 100%; background: var(--accent); }
.rt-plate-btn { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; }
.rt-plate-btn small { font-size: 11px; color: var(--text-3); font-weight: 700; }
.rt-plate-btn strong { font-size: 15px; color: var(--text); }

/* ---- 磁贴看板 ---- */
.bt-hero-grid { display: grid; grid-template-columns: 1.25fr 1fr; gap: 10px; }
.bt-main-tile {
  display: flex; flex-direction: column; justify-content: space-between; align-items: flex-start;
  padding: 18px 16px; background: var(--accent-grad) !important; color: var(--on-accent) !important;
  border-color: transparent !important; box-shadow: var(--accent-shadow);
}
.bt-main-tile .fault { background: rgba(255, 255, 255, 0.22); color: inherit; border: 0; }
.bt-state { font-size: 24px; font-weight: 850; margin-top: 8px; }
.bt-kw { font-size: 28px; font-weight: 850; font-variant-numeric: tabular-nums; margin-top: 6px; }
.bt-main-tile small { font-size: 12px; opacity: 0.88; }
.bt-sub-col { display: flex; flex-direction: column; gap: 10px; }
.bt-sub-tile { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 4px; padding: 14px; }
.bt-sub-tile small { font-size: 12px; color: var(--text-3); font-weight: 650; }
.bt-sub-tile strong { font-size: 18px; font-weight: 820; color: var(--text); font-variant-numeric: tabular-nums; }
.bt-phase-trio { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.bt-phase-box { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px 8px; text-align: center; }
.bt-phase-box b { font-size: 12px; padding: 2px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-text); }
.bt-phase-box strong { font-size: 18px; font-weight: 820; color: var(--text); font-variant-numeric: tabular-nums; }
.bt-phase-box strong small { font-size: 11px; margin-inline-start: 1px; color: var(--text-3); }
.bt-phase-box span { font-size: 12px; font-weight: 700; color: var(--text-2); font-variant-numeric: tabular-nums; }

/* ---- 商务稳重 ---- */
.bz-hero-card { display: flex; flex-direction: column; gap: 14px; padding: 18px; border-top: 2.5px solid var(--accent); }
.bz-hero-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid var(--border-2); }
.bz-eyebrow { display: block; font-size: 10px; font-weight: 800; letter-spacing: 0.12em; color: var(--accent-text); }
.bz-state { display: block; margin-top: 4px; font-size: 26px; font-weight: 820; color: var(--text); }
.bz-kpi-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.bz-kpi { padding: 11px 12px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--border-2); }
.bz-kpi.link { cursor: pointer; border-color: var(--accent-border); }
.bz-kpi small { display: block; font-size: 11.5px; color: var(--text-3); }
.bz-kpi b { display: block; margin-top: 3px; font-size: 18px; font-weight: 800; color: var(--text); font-variant-numeric: tabular-nums; }
.bz-kpi b.accent { color: var(--accent-text); }
.bz-phase-table { display: grid; grid-template-columns: repeat(3, 1fr); padding: 14px 8px; text-align: center; }
.bz-phase-col { display: flex; flex-direction: column; gap: 3px; border-inline-end: 1px solid var(--border-2); padding: 0 6px; }
.bz-phase-col:last-child { border-inline-end: 0; }
.bz-phase-col small { font-size: 11px; font-weight: 800; color: var(--accent-text); }
.bz-phase-col strong { font-size: 16px; font-weight: 780; color: var(--text); font-variant-numeric: tabular-nums; }
.bz-phase-col span { font-size: 12.5px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.bz-meta-card { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; }

/* ---- 极客矩阵 ---- */
.mx-console-head { display: flex; flex-direction: column; gap: 10px; border-color: var(--accent-border); }
.mx-status-line { display: flex; justify-content: space-between; align-items: center; }
.mx-main-readout { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.mx-big-state { font-size: 28px; font-weight: 850; color: var(--text); }
.mx-big-kw { font-family: monospace; font-size: 24px; font-weight: 800; color: var(--accent-text); }
.mx-meta-strip { display: flex; justify-content: space-between; gap: 12px; padding-top: 8px; border-top: 1px solid var(--border-2); font-size: 13px; color: var(--text-2); }
.mx-meta-strip b { font-family: monospace; color: var(--text); }
.mx-table { padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; font-family: monospace; }
.mx-tr { display: grid; grid-template-columns: 0.7fr 1.1fr 1.1fr 1.2fr; align-items: center; font-size: 13px; padding: 4px 0; border-bottom: 1px solid var(--border-2); }
.mx-tr:last-child { border-bottom: 0; }
.mx-th { font-size: 11px; color: var(--text-3); font-weight: 700; }
.mx-tr b { color: var(--accent-text); }
.mx-tr em { font-style: normal; color: var(--warn); text-align: end; }
.mx-shortcuts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.mx-chip { padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; }
.mx-chip small { font-size: 11px; color: var(--text-3); }
.mx-chip b { font-family: monospace; font-size: 14px; color: var(--accent-text); }
.mx-net-box { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; }
.mx-kv { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; font-size: 13px; }
.mx-kv span { color: var(--text-3); flex: none; }
.mx-kv b { font-family: monospace; color: var(--text); text-align: end; overflow-wrap: anywhere; }
</style>
