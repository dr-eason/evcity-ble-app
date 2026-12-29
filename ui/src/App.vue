<template>
  <!-- 合并后（AC06 + M01）：扫描页、语言、隐私协议、按类型分模块都在这里。点了 M01 的桩就换成
       m01/M01App.vue（按 AC06 的样子重做的 M01 页面）；其余页面还是 AC06 原来的。 -->
  <M01App v-if="mod === 'm01'" ref="m01Ref" :lang="lang" :device-type="motorType" @check-update="checkAppUpdate" @exit="onM01Exit" @set-lang="storeLang" />
  <main v-else class="app" :class="{ 'privacy-page': page === 'privacy', 'scan-page': page === 'scan', tabbed: tabBarOn }">
    <header class="top">
      <div>
        <svg class="logo" viewBox="0 0 108 28" width="108" height="28" aria-label="EVCITY">
          <text x="0" y="20" fill="var(--accent, #f5c400)" font-size="22" font-weight="800" font-family="sans-serif">EVCITY</text>
          <rect x="0" y="25" width="32" height="2.5" rx="1.25" fill="var(--accent, #f5c400)"/>
        </svg>
        <p class="sub">{{ t(pageTitle) }}</p>
        <p v-if="page !== 'scan' && faultText" class="fault on">{{ t(faultText) }}</p>
      </div>
      <div v-if="page === 'scan' || isTabPage(page)" class="top-acts">
        <button type="button" class="skin-btn" :aria-label="t('界面皮肤')" :title="t('界面皮肤')" @click="openSkin">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"
                  d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1-2-2 2 2 0 0 1 2-2h3a4 4 0 0 0 4-4c0-2.8-3.1-5-7-5z"/>
            <circle cx="8" cy="10" r="1.25" fill="currentColor"/>
            <circle cx="11.5" cy="7.5" r="1.25" fill="currentColor"/>
            <circle cx="15.5" cy="9" r="1.25" fill="currentColor"/>
          </svg>
        </button>
        <button v-if="page === 'scan' || isTabPage(page)" class="lang" @click="openLang">{{ currentLangName }}</button>
      </div>
      <!-- 首次启动强制先选皮肤时，顶栏右上只提供语言切换，不显示「返回」跳过引导。 -->
      <div v-else-if="page === 'skin' && firstSkinPick" class="top-acts">
        <button class="lang" @click="openLang">{{ currentLangName }}</button>
      </div>
      <!-- t442u：联网充电桩页右上是「返回」，旁边一颗金色齿轮进设置子页（远程升级）。齿轮和底部标签栏「设置」同一个图形。 -->
      <div v-else-if="page === 'iot'" class="top-acts">
        <button class="top-gear" :aria-label="t('设置')" :title="t('设置')" @click="openIotSet">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path fill="currentColor" d="M19.4 13.4a7.8 7.8 0 0 0 .1-1.4 7.8 7.8 0 0 0-.1-1.4l2-1.6-2-3.4-2.4 1a7.2 7.2 0 0 0-1.2-.7L15.2 3h-6.4L8.2 6a7.2 7.2 0 0 0-1.2.7l-2.4-1-2 3.4 2 1.6a7.8 7.8 0 0 0 0 2.8l-2 1.6 2 3.4 2.4-1a7.2 7.2 0 0 0 1.2.7L8.8 21h6.4l.6-2.9a7.2 7.2 0 0 0 1.2-.7l2.4 1 2-3.4-2-1.6zM12 15.2A3.2 3.2 0 1 1 12 8.8a3.2 3.2 0 0 1 0 6.4z"/>
          </svg>
        </button>
        <button class="text" @click="back">{{ t('返回') }}</button>
      </div>
      <button v-else class="text" @click="back">{{ t('返回') }}</button>
    </header>

    <!-- 极简触控（nordic）：顶部分段胶囊切换器取代底部标签栏 -->
    <nav v-if="tabBarOn && layoutId === 'nordic'" class="nordic-seg" role="tablist">
      <button v-for="item in TABS" :key="'nd-' + item.id" type="button" class="nordic-seg-btn"
              :class="{ on: page === item.id }" role="tab"
              :aria-selected="page === item.id ? 'true' : 'false'" @click="goTab(item.id)">
        {{ t(item.label) }}
      </button>
    </nav>

    <!-- 机械拟物（retro）：顶部带发光 LED 灯珠的实体机械琴键栏 -->
    <nav v-if="tabBarOn && layoutId === 'retro'" class="retro-keys" role="tablist">
      <button v-for="item in TABS" :key="'rt-' + item.id" type="button" class="retro-key"
              :class="{ on: page === item.id }" role="tab"
              :aria-selected="page === item.id ? 'true' : 'false'" @click="goTab(item.id)">
        <i class="retro-led" aria-hidden="true"></i>
        <span>{{ t(item.label) }}</span>
      </button>
    </nav>

    <!-- 萌趣可爱（cute）：右侧糖果气泡悬浮导航坞 -->
    <aside v-if="tabBarOn && layoutId === 'cute'" class="bento-dock">
      <button v-for="item in TABS" :key="'bt-' + item.id" type="button" class="bento-dock-btn"
              :class="{ on: page === item.id }" @click="goTab(item.id)">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-if="item.id === 'charge'" fill="currentColor" d="M13.2 2 4.5 13.4h6.2L9.8 22l8.7-11.4h-6.2L13.2 2z"/>
          <g v-else-if="item.id === 'sched'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3.5" y="5" width="17" height="15.5" rx="3"/>
            <path d="M3.5 10h17M8 3v4M16 3v4M12 13v3.2l2.2 1.4"/>
          </g>
          <path v-else fill="currentColor" d="M19.4 13.4a7.8 7.8 0 0 0 .1-1.4 7.8 7.8 0 0 0-.1-1.4l2-1.6-2-3.4-2.4 1a7.2 7.2 0 0 0-1.2-.7L15.2 3h-6.4L8.2 6a7.2 7.2 0 0 0-1.2.7l-2.4-1-2 3.4 2 1.6a7.8 7.8 0 0 0 0 2.8l-2 1.6 2 3.4 2.4-1a7.2 7.2 0 0 0 1.2.7L8.8 21h6.4l.6-2.9a7.2 7.2 0 0 0 1.2-.7l2.4 1 2-3.4-2-1.6zM12 15.2A3.2 3.2 0 1 1 12 8.8a3.2 3.2 0 0 1 0 6.4z"/>
        </svg>
        <span>{{ t(item.label) }}</span>
      </button>
      <span class="bento-dock-sep" aria-hidden="true"></span>
      <button type="button" class="bento-dock-btn" @click="openSkin">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"
                d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1-2-2 2 2 0 0 1 2-2h3a4 4 0 0 0 4-4c0-2.8-3.1-5-7-5z"/>
        </svg>
        <span>{{ t('皮肤') }}</span>
      </button>
    </aside>

    <!-- 极客矩阵（matrix）：左侧竖向操控导轨 -->
    <aside v-if="tabBarOn && layoutId === 'matrix'" class="matrix-rail">
      <span class="matrix-rail-brand" dir="ltr">EVC//AC</span>
      <button v-for="item in TABS" :key="'mx-' + item.id" type="button" class="matrix-rail-btn"
              :class="{ on: page === item.id }" @click="goTab(item.id)">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-if="item.id === 'charge'" fill="currentColor" d="M13.2 2 4.5 13.4h6.2L9.8 22l8.7-11.4h-6.2L13.2 2z"/>
          <g v-else-if="item.id === 'sched'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3.5" y="5" width="17" height="15.5" rx="3"/>
            <path d="M3.5 10h17M8 3v4M16 3v4M12 13v3.2l2.2 1.4"/>
          </g>
          <path v-else fill="currentColor" d="M19.4 13.4a7.8 7.8 0 0 0 .1-1.4 7.8 7.8 0 0 0-.1-1.4l2-1.6-2-3.4-2.4 1a7.2 7.2 0 0 0-1.2-.7L15.2 3h-6.4L8.2 6a7.2 7.2 0 0 0-1.2.7l-2.4-1-2 3.4 2 1.6a7.8 7.8 0 0 0 0 2.8l-2 1.6 2 3.4 2.4-1a7.2 7.2 0 0 0 1.2.7L8.8 21h6.4l.6-2.9a7.2 7.2 0 0 0 1.2-.7l2.4 1 2-3.4-2-1.6zM12 15.2A3.2 3.2 0 1 1 12 8.8a3.2 3.2 0 0 1 0 6.4z"/>
        </svg>
        <span>{{ t(item.label) }}</span>
      </button>
      <span class="matrix-rail-spacer"></span>
      <button type="button" class="matrix-rail-btn" @click="openSkin">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"
                d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1-2-2 2 2 0 0 1 2-2h3a4 4 0 0 0 4-4c0-2.8-3.1-5-7-5z"/>
        </svg>
        <span>{{ t('皮肤') }}</span>
      </button>
      <button type="button" class="matrix-rail-btn exit" @click="disconnect">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0"/>
        </svg>
        <span>{{ t('断开') }}</span>
      </button>
    </aside>

    <Ac06SkinScan v-if="layoutId !== 'classic' && page === 'scan'"
                  :layout="layoutId" :scanning="scanning" :note="note" :scan-warn="scanWarn"
                  :iot-rows="iotRows" :scan-rows="scanRows" :devices-count="devices.length"
                  :shown-name="shownName" :type-labels="TYPE_LABELS"
                  :app-version-short="appVersionShort" :h5-rev-text="h5RevTextFooter" :t="t"
                  @scan="scan" @hold="scanHold" @release="scanRelease" @connect="connect"
                  @iot-tap="iotTap" @iot-down="iotPressStart" @iot-move="iotPressMove" @iot-up="iotPressUp"
                  @iot-add="openIotAdd" @restart="restartApp" @privacy="openPrivacy('scan')"
                  @check-update="checkAppUpdate" />

    <template v-else-if="page === 'scan'">
    <section v-if="page === 'scan'" class="body scan">
      <div class="scan-head">
        <span v-if="scanning" class="radar-dot" aria-hidden="true"></span>
        <p class="note">{{ t(note) }}</p>
      </div>
      <p v-if="scanWarn" class="note warn">{{ t(scanWarn) }}</p>
      <!-- t441u：只有一个列表、一个滚动区（.scan-list）。联网充电桩（AC-69，iot.js：手动添加的 6 位 SN，走 IOT 接口，
           不走蓝牙，点开是 IotPile.vue）排在最上面，蓝牙扫到的桩接在下面，两种卡同一套 card device pile 样式；
           联网卡用「联网充电桩」小标和在线 / 离线徽章区分。联网卡不交给 scan-list.js，不参与信号排序；
           「添加联网充电桩」在底部按钮区。 -->
      <div class="scan-list" @pointerdown="scanHold('p')" @pointerup="scanRelease('p')" @pointercancel="scanRelease('p')" @pointerleave="scanRelease('p')"
           @touchstart.passive="scanHold('t')" @touchend="scanRelease('t')" @touchcancel="scanRelease('t')">
        <!-- t479u：联网卡长按（IOT_PRESS_MS）弹「修改 / 删除 / 取消」；滑动、松手太早都不弹，长按以后那一下点击不进详情。
             蓝牙卡没有这个菜单。 -->
        <button v-for="item in iotRows" :key="'iot-' + item.sn" class="card device pile iot-row" @click="iotTap(item.sn)"
                @pointerdown="iotPressStart($event, item.sn)" @pointermove="iotPressMove($event)" @pointerup="iotPressUp"
                @pointercancel="iotPressUp" @pointerleave="iotPressUp" @contextmenu.prevent>
          <svg class="pile-mark" viewBox="0 0 240 320" aria-hidden="true">
            <g fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="54" y="22" width="132" height="248" rx="32"/>
              <rect x="97" y="48" width="46" height="14" rx="7" fill="var(--accent, #f5c400)" stroke="none"/>
              <path d="M78 140 a60 60 0 0 1 84 0"/>
              <path d="M94 160 a36 36 0 0 1 52 0"/>
              <circle cx="120" cy="184" r="7" fill="currentColor" stroke="none"/>
              <path d="M111 236 v34"/>
              <path d="M129 236 v34"/>
            </g>
          </svg>
          <span>
            <strong v-if="item.named">{{ item.title }}</strong>
            <strong v-else dir="ltr">{{ item.label }}</strong>
            <b class="kind">{{ t('联网充电桩') }}</b>
            <small v-if="item.named" dir="ltr">{{ item.label }}</small>
          </span>
          <em class="iot-badge" :class="'iot-' + item.kind">{{ t(item.badge) }}</em>
        </button>
        <button v-for="item in scanRows" :key="item.addr" class="card device pile" :class="'kind-' + item.type" @click="connect(item)">
          <svg v-if="isMotorcycle(item.type)" class="pile-mark" viewBox="0 0 240 320" aria-hidden="true">
            <g fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="30" y="22" width="180" height="248" rx="28"/>
              <rect x="97" y="46" width="46" height="14" rx="7" fill="var(--accent, #f5c400)" stroke="none"/>
              <circle v-for="n in 10" :key="n" :cx="((n - 1) % 2) ? 158 : 82" :cy="96 + Math.floor((n - 1) / 2) * 34" r="11"/>
              <path d="M98 270 v34"/>
              <path d="M142 270 v34"/>
            </g>
          </svg>
          <svg v-else class="pile-mark" viewBox="0 0 240 320" aria-hidden="true">
            <g fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="54" y="22" width="132" height="248" rx="32"/>
              <rect x="97" y="48" width="46" height="14" rx="7" fill="var(--accent, #f5c400)" stroke="none"/>
              <circle cx="120" cy="148" r="30"/>
              <circle cx="120" cy="148" r="16" stroke-width="4.5"/>
              <circle cx="120" cy="142" r="2.2" fill="currentColor" stroke="none"/>
              <circle cx="112" cy="152" r="2.2" fill="currentColor" stroke="none"/>
              <circle cx="128" cy="152" r="2.2" fill="currentColor" stroke="none"/>
              <path d="M98 174 h44 v42 c0 14 -9 20 -22 20 s-22 -6 -22 -20 z"/>
              <path d="M111 198 h18" stroke-width="4.5"/>
              <path d="M111 236 v34"/>
              <path d="M129 236 v34"/>
            </g>
          </svg>
          <span>
            <strong dir="auto">{{ shownName(item).name }}</strong>
            <b v-if="item.type !== TYPE_AC06" class="kind">{{ t(TYPE_LABELS[item.type]) }}</b>
            <!-- AC-70：有别名时副标题写出默认名称和编号 -->
            <small><template v-if="shownName(item).aliased"><bdi dir="ltr">{{ shownName(item).real }}</bdi> · </template>{{ item.addr }}</small>
          </span>
          <em>{{ item.rssi }}</em>
        </button>
        <p v-if="!devices.length" class="empty">{{ t('附近还没有名为 EVC 的充电桩') }}</p>
      </div>
      <!-- 底部按钮区（t441u）：扫描是通栏金色主按钮；「添加联网充电桩」和「没搜到，关闭重试」并排一行；隐私协议、版本在最下面。 -->
      <div class="scan-dock">
        <div class="scan-main"><button class="go" @click="scan">{{ scanning ? t('停止扫描') : t('扫描充电桩') }}</button></div>
        <button class="ghost scan-two" @click="openIotAdd">{{ t('添加联网充电桩') }}</button>
        <button class="ghost scan-two" @click="restartApp">{{ t('没搜到，关闭重试') }}</button>
        <button class="privacy-link" @click="openPrivacy('scan')">{{ t('隐私协议') }}</button>
        <!-- App 版本后面接界面热更新的修订号（V3.04 · 热更新 (r0)，见 h5-update.js）；点一下检查更新
             （只查界面热更新，不再查安装包，见 app-update.js）。下面一行不显眼的出品方是品牌名，不翻译。 -->
        <p class="appver scan-ver" role="button" tabindex="0" :aria-label="t('检查更新')" @click="checkAppUpdate" @keydown.enter="checkAppUpdate">{{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevTextFooter }}</bdi></p>
        <p class="powerby" dir="ltr">Power by EVCITY &amp;&amp; GCSS</p>
      </div>
    </section>
    </template>

    <section v-else-if="page === 'iotadd'" class="body">
      <!-- t436u：设备 SN 是 6 位（蓝牙名 EVC_ / EVCM_ / EVCM02_ 后面那 6 位）。用户填什么用什么（只去首尾空白），不剥也不加前缀。
           t439u：填错的提示紧跟输入框；说明拆成两句短的（SN 规则、走服务器），占位字给例子。 -->
      <p class="label">{{ t('设备 SN（6 位）') }}</p>
      <input v-model="iotInput" class="field" maxlength="6" autocomplete="off" autocapitalize="off" spellcheck="false"
             dir="ltr" placeholder="A1B2C3" @keydown.enter="addIot">
      <p v-if="iotAddWhy" class="note warn">{{ t(iotAddWhy) }}</p>
      <p class="note">{{ t('蓝牙名 EVC_ / EVCM_ / EVCM02_ 后面那 6 位英文字母或数字，不带前缀。例：EVC_A1B2C3 填 A1B2C3') }}</p>
      <p class="note">{{ t('添加后通过服务器查看和控制，不用蓝牙') }}</p>
      <button class="go" @click="addIot">{{ t('添加') }}</button>
      <!-- t479u：扫码添加。原生开相机解码（qr-scan.js），扫到的文本按 iot.js 的 extractSn 取 SN，再走和手动添加同一套
           校验；合格就加进列表回扫描页，不合格留在这页、写明原因。老安装包没有扫码桥：写要升级 App。 -->
      <button class="ghost iot-scan" :disabled="iotScanBusy" @click="scanIotQr">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4M7 12h10"/>
        </svg>
        <span>{{ iotScanBusy ? t('正在打开相机…') : t('扫码添加') }}</span>
      </button>
      <p v-if="iotScanWhy" class="note" :class="{ warn: iotScanWarn }">{{ t(iotScanWhy) }}</p>
      <p v-if="iotScanRaw" class="note iot-scan-raw">{{ t('扫到的内容：') }}<bdi dir="ltr">{{ iotScanRaw }}</bdi></p>
      <p class="note">{{ t('对准充电桩屏幕上的二维码，扫到设备 SN 就自动添加') }}</p>
    </section>

    <!-- t479u：改一台联网充电桩（扫描页长按 →「修改」）。名称只存在这台手机上；SN 规则和添加一样。 -->
    <section v-else-if="page === 'iotedit'" class="body">
      <p class="label">{{ t('名称（可不填）') }}</p>
      <input v-model="iotEditName" class="field" :maxlength="IOT_NAME_MAX" autocomplete="off" spellcheck="false"
             :placeholder="iotEditOld" @keydown.enter="saveIotEdit">
      <p class="note">{{ t('只在这台手机上显示，不发到充电桩和服务器。最长 24 个字，留空就只显示 SN') }}</p>
      <p class="label">{{ t('设备 SN（6 位）') }}</p>
      <input v-model="iotEditSn" class="field" maxlength="6" autocomplete="off" autocapitalize="off" spellcheck="false"
             dir="ltr" placeholder="A1B2C3" @keydown.enter="saveIotEdit">
      <p class="note">{{ t('改了 SN 就按新的 SN 查询和控制') }}</p>
      <button class="go save" :class="saveCls('iotedit')" :disabled="saveOff('iotedit')" @click="saveIotEdit">{{ saveLbl('iotedit') }}</button>
      <p v-if="saveWhy('iotedit')" class="save-why" :class="saveTone('iotedit')">{{ saveWhy('iotedit') }}</p>
    </section>

    <!-- 联网充电桩页和它的设置子页（t442u，远程升级在子页里）是同一个 IotPile：进出子页不重建，轮询（有应答隔 2 秒）和选好的固件都还在。 -->
    <IotPile v-else-if="page === 'iot' || page === 'iotset'" :key="iotSn" :sn="iotSn" :t="t"
             :view="page === 'iotset' ? 'settings' : 'main'" @remove="removeIot" />

    <Ac06SkinCharge v-else-if="layoutId !== 'classic' && page === 'charge'"
                    :layout="layoutId" :state-text="stateText" :fault-text="faultText"
                    :duration="duration" :power="power" :energy="energy"
                    :phases="phases" :volts="volts" :amps="amps" :imax="imax" :fw="fw"
                    :phase-brief="phaseBrief" :clock="clock" :toggle-off="toggleOff" :stop-btn="stopBtn"
                    :lte-home="lteHome" :lte-home-line="lteHomeLine" :wifi-saved="wifiSaved" :wifi="wifi"
                    :ocpp-kind="ocppKind" :ocpp-text="ocppText" :sched-label="schedLabel" :note="note"
                    :app-version-short="appVersionShort" :h5-rev-text="h5RevTextFooter" :t="t"
                    @start="tapStart" @stop="tapStop" @go-sched="goTab('sched')"
                    @disconnect="disconnect" @check-update="checkAppUpdate"
                    @open-imax="openImax" @open-phase="openPhase" @open-cfg="openCfg" @open-ota="openOta" />

    <section v-else-if="page === 'charge'" class="body">
      <div class="charge-hero">
        <p class="state">{{ t(stateText) }}</p>
        <p class="fault" :class="{ on: faultText }">{{ faultText ? t(faultText) : t('无故障') }}</p>
      </div>
      <div class="times three">
        <div>
          <small>{{ t('已充电') }}</small>
          <strong>{{ duration }}</strong>
        </div>
        <div>
          <small>{{ t('充电功率') }}</small>
          <strong>{{ power }}</strong>
        </div>
        <div>
          <small>{{ t('电量') }}</small>
          <strong>{{ energy }}</strong>
        </div>
      </div>
      <div class="grid">
        <div v-for="(name, i) in phases" :key="name" class="cell">
          <b>{{ name }}</b>
          <strong>{{ volts[i] }}</strong>
          <small>V</small>
          <strong>{{ amps[i] }}</strong>
          <small>A</small>
        </div>
      </div>
      <div class="clockbox">
        <small>{{ t('系统时间') }}</small>
        <b>{{ t(clock) }}</b>
      </div>
      <div class="pair">
        <button class="go" :disabled="toggleOff.start" @click="tapStart">{{ t('启动') }}</button>
        <button class="ghost" :disabled="stopBtn.disabled || toggleOff.stop" @click="tapStop">{{ t('停止') }}<template v-if="stopBtn.disabled"> ({{ stopBtn.seconds }} s)</template></button>
      </div>
      <p v-if="stopBtn.disabled" class="note">{{ t('等待车端关闭，请勿重复点击停止') }}</p>
      <div class="linkbox">
        <small>{{ lteHome ? t('4G 网络') : t('已配置热点') }}</small>
        <strong>{{ lteHome ? (lteHome.oper || '--') : t(wifiSaved) }}</strong>
        <span>{{ lteHome ? lteHomeLine : t(wifi) }}</span>
        <span class="ocpp" :class="ocppKind">{{ t(ocppText) }}</span>
      </div>
      <button class="card device" @click="goTab('sched')">
        <span><strong>{{ t('预约充电') }}</strong><small>{{ t('按充电桩时区的钟点启动') }}</small></span>
        <em>{{ schedLabel }}</em>
      </button>
      <p class="note">{{ t(note) }}</p>
      <button class="text alone" @click="disconnect">{{ t('断开蓝牙') }}</button>
      <p class="appver" @click="checkAppUpdate">{{ t('App 版本') }} <bdi dir="ltr">{{ appVersionShort }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevTextFooter }}</bdi></p>
    </section>

    <section v-else-if="page === 'gate'" class="body">
      <p class="note">{{ t('连接这台充电桩需要屏幕上的管理员密码。通过一次后，这台手机会记住，下次连接自动核对。') }}</p>
      <!-- 6 位数字不用系统输入法：这一页没有任何输入框，方格只是显示，键盘是自己画的（PinPad.vue）。
           满 6 位自动核对；「保存密码」也是按钮，不是 checkbox。 -->
      <PinPad :value="gateInput" :clear-label="t('清空')" :back-label="t('退格')"
              :cells-label="t('已输入 {n} 位，共 6 位', { n: gateInput.length })" @key="gatePadKey" />
      <p class="note">{{ gateNoteShown }}</p>
      <button type="button" class="row check" role="switch" :aria-checked="gateSave ? 'true' : 'false'" @click="gateSave = !gateSave">
        <span>
          <strong>{{ t('保存密码') }}</strong>
          <small>{{ t('保存在这台手机上，下次自动连接') }}</small>
        </span>
        <i class="tick" :class="{ on: gateSave }" aria-hidden="true"></i>
      </button>
      <button class="go" :disabled="gateLockLeft > 0" @click="submitGate">{{ gateLockLeft > 0 ? t('已锁定（{s} 秒）', { s: gateLockLeft }) : t('连接') }}</button>
    </section>

    <section v-else-if="page === 'lang'" class="body">
      <button v-for="item in languages" :key="item.id" class="card device" @click="setLang(item.id)">
        <span><strong>{{ item.name }}</strong></span>
        <em>{{ lang === item.id ? '✓' : '' }}</em>
      </button>
    </section>

    <section v-else-if="page === 'skin'" class="body">
      <SkinPicker :layout-id="layoutId" :model-value="skinId" :first-launch="firstSkinPick" :t="t"
                  @select-layout="pickLayout" @select="pickSkin" @confirm="confirmFirstSkin" />
    </section>

    <section v-else-if="page === 'privacy'" class="body privacy-wrap">
      <PrivacyPolicy :lang="lang" />
    </section>

    <Ac06SkinMenu v-else-if="layoutId !== 'classic' && page === 'menu'"
                  :layout="layoutId" :groups="ac06MenuGroups" :t="t" @disconnect="disconnect" />

    <section v-else-if="page === 'menu'" class="body settings">
      <p class="group-title">{{ t('充电设置') }}</p>
      <div class="group">
        <button class="card device" @click="openImax">
          <span><strong>{{ t('最大电流') }}</strong><small>{{ t('方波按这个电流发，充电中立即生效') }}</small></span>
          <em>{{ imax }} A</em>
        </button>
        <button class="card device" @click="page = 'plug'">
          <span><strong>{{ t('即插即充') }}</strong><small>{{ plugDip ? t('拨码2 强制打开') : t('插枪后自动开始') }}</small></span>
          <em>{{ plugDip ? t('拨码开') : (plug ? t('开') : t('关')) }}</em>
        </button>
        <button class="card device" @click="openGbStop">
          <span><strong>{{ t('严格模式') }}</strong><small>{{ t('按 GB/T 18487.1-2023 的停止和故障时序') }}</small></span>
          <em>{{ gbStopKnown ? (gbStopOn ? t('开') : t('关')) : '›' }}</em>
        </button>
        <button class="card device" @click="openCards">
          <span><strong>{{ t('本地IC卡') }}</strong><small>{{ t('白名单里的卡直接刷卡启动和停止') }}</small></span>
          <em>›</em>
        </button>
        <button class="card device" @click="openNetStop">
          <span><strong>{{ t('断网停充') }}</strong><small>{{ t('OCPP 掉线超时后停止充电') }}</small></span>
          <em>{{ netStopOn ? (t('开') + ' ' + netStopSec + ' s') : t('关') }}</em>
        </button>
        <button class="card device" @click="openOrders">
          <span><strong>{{ t('充电记录') }}</strong><small>{{ t('最近 10 次，存在充电桩里') }}</small></span>
          <em>›</em>
        </button>
      </div>
      <p class="group-title">{{ t('网络与平台') }}</p>
      <div class="group">
        <button class="card device" @click="openWifi">
          <span><strong>{{ t('WiFi 配网') }}</strong><small>{{ t('热点') }}</small></span>
          <em>{{ wifiOn ? t('开') : t('关') }}</em>
        </button>
        <button class="card device" @click="openLte">
          <span><strong>{{ t('4G 设置') }}</strong><small>{{ t('移动网络和 APN') }}</small></span>
          <em>{{ lteBrief }}</em>
        </button>
        <button class="card device" @click="openOcpp">
          <span><strong>{{ t('OCPP 服务器') }}</strong><small>{{ t('平台地址') }}</small></span>
          <em>{{ ocppOn ? t('开') : t('关') }}</em>
        </button>
        <button class="card device" @click="openOcfw">
          <span><strong>{{ t('OCPP上报版本号') }}</strong><small>{{ ocfwText || t('跟固件版本相同') }}</small></span>
          <em>{{ ocfwOn ? t('开') : t('关') }}</em>
        </button>
      </div>
      <p class="group-title">{{ t('保护与屏幕') }}</p>
      <div class="group">
        <button class="card device" @click="openCfg">
          <span><strong>{{ t('保护设置') }}</strong><small>{{ t('过压、欠压、CP、接地、漏电') }}</small></span>
          <em>›</em>
        </button>
        <button class="card device" @click="openPhase">
          <span><strong>{{ t('相位') }}</strong><small>{{ t('单相或三相，决定 L2、L3 是否参与保护判断') }}</small></span>
          <em class="ver">{{ phaseBrief }}</em>
        </button>
        <button class="card device" @click="openTz">
          <span><strong>{{ t('时区设置') }}</strong><small>{{ t('屏幕、充电记录和预约的钟点按这个时区') }}</small></span>
          <em class="ver">{{ tzBrief }}</em>
        </button>
        <button class="card device" @click="openScrLang">
          <span><strong>{{ t('屏幕语言') }}</strong><small>{{ t('充电桩屏幕首页的显示语言') }}</small></span>
          <em class="ver">{{ scrLangBrief }}</em>
        </button>
        <button class="card device" @click="openScrTheme">
          <span><strong>{{ t('屏幕颜色') }}</strong><small>{{ t('充电桩屏幕充电界面的配色') }}</small></span>
          <em class="ver"><i v-if="scrThemeKnown" class="swatch" :style="{ background: screenThemeColor(scrTheme) }"></i>{{ scrThemeBrief }}</em>
        </button>
        <button class="card device" @click="openQr">
          <span><strong>{{ t('屏幕二维码') }}</strong><small>{{ t('未充电时显示在首页右侧') }}</small></span>
          <em>{{ qrOn ? t('开') : t('关') }}</em>
        </button>
      </div>
      <p class="group-title">{{ t('维护') }}</p>
      <div class="group">
        <button class="card device" @click="openProfiles">
          <span><strong>{{ t('一键配置') }}</strong><small>{{ t('保存在手机上，可下发到任意一台同型号充电桩') }}</small></span>
          <em>{{ profiles.length ? profiles.length : '›' }}</em>
        </button>
        <button class="card device" @click="openOta">
          <span><strong>{{ t('固件升级') }}</strong><small>{{ t('选择本机上的应用固件，校验后发给充电桩') }}</small></span>
          <em>{{ fw }}</em>
        </button>
        <button class="card device" @click="openModver">
          <span><strong>{{ t('蓝牙WiFi版本') }}</strong><small>{{ t('蓝牙/WiFi 模组的版本号和固件版本号') }}</small></span>
          <em class="ver">{{ modverBrief }}</em>
        </button>
        <button class="card device" @click="openTelemetry">
          <span><strong>{{ t('遥测') }}</strong><small>{{ t('遥测串口每秒发送状态') }}</small></span>
          <em>{{ telemetry ? t('开') : t('关') }}</em>
        </button>
        <button class="card device" @click="openReboot">
          <span><strong>{{ t('重启') }}</strong><small>{{ t('正在充电会先停止，然后复位') }}</small></span>
          <em>›</em>
        </button>
      </div>
      <p class="group-title">{{ t('关于') }}</p>
      <div class="group">
        <button class="card device" @click="openSkin">
          <span><strong>{{ t('界面皮肤') }}</strong><small>{{ t('切换这个 App 的配色与外观风格') }}</small></span>
          <em class="ver"><i class="swatch" :style="{ background: activeTheme.accent }"></i>{{ skinSummaryLabel }}</em>
        </button>
        <button class="card device" @click="openRename">
          <span><strong>{{ t('设备名称') }}</strong><small>{{ t('只在这台手机上显示，不改充电桩') }}</small></span>
          <em class="alias-name" dir="ltr">{{ linkShownName || '›' }}</em>
        </button>
        <button class="card device" @click="openAuthInfo">
          <span><strong>{{ t('管理员密码') }}</strong><small>{{ t('连接时核对屏幕上的 6 位密码') }}</small></span>
          <em>{{ gateRemembered ? t('已记住') : t('未记住') }}</em>
        </button>
        <button class="card device" @click="openPinMenu">
          <span><strong>{{ t('修改密码') }}</strong><small>{{ t('修改管理员密码或超级密码') }}</small></span>
          <em>›</em>
        </button>
        <button class="card device" @click="openPrivacy('menu')">
          <span><strong>{{ t('隐私协议') }}</strong></span>
          <em>›</em>
        </button>
        <div class="card device" role="button" tabindex="0" @click="checkAppUpdate" @keydown.enter="checkAppUpdate">
          <span><strong>{{ t('App 版本') }}</strong></span>
          <em class="ver"><bdi dir="ltr">{{ appVersionLong }}</bdi> <bdi dir="ltr">·</bdi> {{ t('热更新') }} <bdi dir="ltr">{{ h5RevText }}</bdi></em>
        </div>
      </div>
      <button class="text alone" @click="disconnect">{{ t('断开蓝牙') }}</button>
    </section>

    <section v-else-if="page === 'rename'" class="body">
      <!-- AC-70：蓝牙设备的别名，只存在这台手机上（device-alias.js），不发命令、不改充电桩和广播名。 -->
      <p class="label">{{ t('设备名称') }}</p>
      <input v-model="renameInput" class="field" :maxlength="ALIAS_MAX" autocomplete="off" spellcheck="false"
             :placeholder="renameReal" @keydown.enter="saveRename">
      <p class="note">{{ t('默认') }} · <bdi dir="ltr">{{ renameReal }}</bdi></p>
      <p class="note">{{ t('只在这台手机上显示，不改充电桩') }} · {{ t('名称最长 24 个字') }}</p>
      <button class="go save" :class="saveCls('rename')" :disabled="saveOff('rename')" @click="saveRename">{{ saveLbl('rename') }}</button>
      <p v-if="saveWhy('rename')" class="save-why" :class="saveTone('rename')">{{ saveWhy('rename') }}</p>
    </section>

    <section v-else-if="page === 'authinfo'" class="body">
      <p class="note">{{ gateRemembered ? t('这台手机已记住这台充电桩的管理员密码，下次连接自动核对。') : t('这台手机没有记住这台充电桩的管理员密码，下次连接要输入屏幕上的密码。') }}</p>
      <p v-if="authInfoNote" class="note">{{ t(authInfoNote) }}</p>
      <button class="ghost" :disabled="!gateRemembered" @click="clearRememberedGate">{{ t('清除记住的密码') }}</button>
    </section>

    <!-- 修改密码（PINSET / SUPERGET / SUPERSET，规则在 pin-pad.js）。进来先问一次 SUPERGET：桩回了
         才能改；不回就是固件太旧（或者这一下没收到），给一句提示，不卡在这里。界面上不显示任何密码。 -->
    <section v-else-if="page === 'pinmenu'" class="body">
      <p v-if="pinMenuNote" class="note" :class="{ warn: pinState === 'old' || pinState === 'silent' }">{{ t(pinMenuNote, pinMenuVars) }}</p>
      <button class="card device" :disabled="pinState !== 'ok'" @click="openPinEdit('user')">
        <span><strong>{{ t('修改管理员密码') }}</strong><small>{{ t('屏幕和蓝牙连接共用的 6 位密码') }}</small></span>
        <em>›</em>
      </button>
      <button class="card device" :disabled="pinState !== 'ok'" @click="openPinEdit('super')">
        <span><strong>{{ t('修改超级密码') }}</strong><small>{{ t('忘记管理员密码时，可以用超级密码连接蓝牙并重设。') }}</small></span>
        <em>{{ pinState === 'ok' ? (pinSuperCustom ? t('已修改') : t('默认密码')) : '›' }}</em>
      </button>
      <p v-if="pinState === 'ok' && !pinSuperCustom" class="note warn">{{ t('超级密码默认由设备编号推算，建议修改。') }}</p>
      <button v-if="pinState === 'silent'" class="ghost" @click="probePin">{{ t('重试') }}</button>
    </section>

    <!-- 输两遍新密码：没有输入框，方格和键盘同密码页。改超级密码在发命令之前先弹警告，点了
         「确认修改」才发。 -->
    <section v-else-if="page === 'pinedit'" class="body">
      <p class="note">{{ pinFlow.pad.step === 0 ? t('请输入新的 6 位密码') : t('请再输入一次') }}</p>
      <PinPad :value="pinShown" :active="!pinReady" :disabled="pinFlow.stage !== 'enter'" :clear-label="t('清空')" :back-label="t('退格')"
              :cells-label="t('已输入 {n} 位，共 6 位', { n: pinShown.length })" @key="pinPadKey" />
      <p class="note" :class="{ warn: pinFlow.stage === 'enter' && !!pinFlow.note }">{{ pinFlow.note ? t(pinFlow.note, pinFlow.noteVars) : '' }}</p>
      <button class="go" :disabled="!pinReady || pinFlow.stage !== 'enter'" @click="pinAct({ t: 'confirm' })">{{ t('确认修改') }}</button>
      <div v-if="pinFlow.stage === 'warn'" class="pin-warn" role="alertdialog" aria-modal="true">
        <div class="pin-warn-box">
          <p class="pin-warn-text">{{ t('忘记密码后将无法重置') }}</p>
          <div class="pair">
            <button type="button" @click="pinAct({ t: 'warn-cancel' })">{{ t('取消') }}</button>
            <button type="button" class="go" @click="pinAct({ t: 'warn-ok' })">{{ t('确认修改') }}</button>
          </div>
        </div>
      </div>
    </section>

    <section v-else-if="page === 'profiles'" class="body">
      <p class="note">{{ t('这份配置存在这台手机上，不绑定某一台桩。连上同型号的充电桩后，都可以下发。') }}</p>
      <button class="go" @click="beginSaveProfile">{{ t('从当前充电桩保存') }}</button>
      <div class="pair">
        <button :disabled="!profiles.length" @click="askExport">{{ t('导出到文件') }}</button>
        <button @click="pickImport">{{ t('从文件导入') }}</button>
      </div>
      <input ref="importInput" class="file" type="file" accept="*/*" @change="onImportFile">
      <div v-if="exportAsk" class="card">
        <p class="note">{{ t('导出的文件里有明文的 WiFi 密码和 4G APN 密码，拿到文件的人都能看到。请只存到自己信任的地方，不要随便发给别人。') }}</p>
        <div class="pair">
          <button class="go" @click="confirmExport">{{ t('我知道了，导出') }}</button>
          <button @click="exportAsk = false">{{ t('取消') }}</button>
        </div>
      </div>
      <p v-if="profileFileNote" class="note">{{ profileFileText }}</p>
      <p v-if="!profiles.length" class="empty">{{ t('还没有一键配置') }}</p>
      <article v-for="item in profiles" :key="item.id" class="card">
        <strong>{{ item.name }}</strong>
        <p class="note">{{ profileWhen(item.savedAt) }}</p>
        <p v-if="profileAskId === item.id" class="note">{{ t('把「{name}」下发到当前连接的充电桩？', { name: item.name }) }}</p>
        <label v-if="profileAskId === item.id && hasSection('lte', item.body)" class="row">
          <span>
            <strong>{{ t('同时下发 4G 开关') }}</strong>
            <small v-if="defaultWithLte(item.body)">{{ t('这份配置来自用 4G 联网的充电桩，默认一起下发：打开 4G（会关掉 WiFi），按配置里的 APN 联网。不勾就不改 4G 开关，下发后这台充电桩可能连不上网。') }}</small>
            <small v-else>{{ t('默认不下发。勾选后按这份配置打开或关闭 4G，可能会断开这台充电桩正在用的 WiFi 或 4G 连接。') }}</small>
          </span>
          <input v-model="profileWithLte" type="checkbox">
        </label>
        <p v-if="profileDeleteId === item.id" class="note">{{ t('确认删除这份配置？') }}</p>
        <div v-if="profileAskId === item.id" class="pair">
          <button class="go" @click="startApply(item)">{{ t('确认下发') }}</button>
          <button @click="profileAskId = ''">{{ t('取消') }}</button>
        </div>
        <div v-else-if="profileDeleteId === item.id" class="pair">
          <button class="go" @click="removeProfile(item)">{{ t('确认删除') }}</button>
          <button @click="profileDeleteId = ''">{{ t('取消') }}</button>
        </div>
        <div v-else class="pair">
          <button @click="beginRename(item)">{{ t('重命名') }}</button>
          <button class="go" @click="askApply(item)">{{ t('下发到当前充电桩') }}</button>
        </div>
        <button v-if="profileAskId !== item.id && profileDeleteId !== item.id" class="text" @click="askDelete(item)">{{ t('删除') }}</button>
      </article>
    </section>

    <section v-else-if="page === 'profileName'" class="body">
      <p class="label">{{ t('配置名称') }}</p>
      <input v-model="profileNameInput" class="field" maxlength="32" :placeholder="t('例如 门店标准')">
      <p class="note">{{ t(profileNameNote) }}</p>
      <button class="go" @click="commitProfileName">{{ profileNaming === 'rename' ? t('保存名称') : t('开始读取') }}</button>
    </section>

    <section v-else-if="page === 'profileRun'" class="body">
      <p class="note">{{ profileMode === 'read' ? t('正在从当前充电桩读取') : t('正在下发到当前充电桩') }}</p>
      <p class="state small">{{ profileTitle }}</p>
      <div class="ota-progress">
        <div class="ota-track"><div class="ota-fill" :style="{ width: profilePercent + '%' }"></div></div>
        <p class="note">{{ t('{done} / {total}', { done: profileDone, total: profileTotal }) }}</p>
      </div>
      <div ref="profileLogBox" class="profile-log">
        <p v-for="(row, index) in profileLog" :key="index" :class="row.kind">{{ profileLogText(row) }}</p>
      </div>
      <p v-if="profileDoneNote" class="note">{{ t(profileDoneNote) }}</p>
      <button v-if="profileFinished" class="go" @click="back">{{ t('完成') }}</button>
    </section>

    <section v-else-if="page === 'netstop'" class="body">
      <label class="row">
        <span>
          <strong>{{ t('断网停充') }}</strong>
          <small>{{ t('打开后，OCPP 曾经在线又掉线，持续这么多秒仍未重新在线，并且当时正在充电，就停止。默认关闭。') }}</small>
        </span>
        <input type="checkbox" v-model="netStopOn">
      </label>
      <p class="label">{{ t('断网时长 (秒)') }}</p>
      <input v-model="netStopSec" class="field" inputmode="numeric" maxlength="3">
      <p class="note">{{ t('允许 10 到 600 秒，默认 60') }}</p>
      <p class="note">{{ t(netStopNote) }}</p>
      <button class="go save" :class="saveCls('netstop')" :disabled="saveOff('netstop')" @click="saveNetStop">{{ saveLbl('netstop') }}</button>
      <p v-if="saveWhy('netstop')" class="save-why" :class="saveTone('netstop')">{{ saveWhy('netstop') }}</p>
    </section>

    <section v-else-if="page === 'reboot'" class="body">
      <p class="note">{{ t('正在充电会先停止，然后复位充电桩。') }}</p>
      <p class="note">{{ t(rebootNote) }}</p>
      <div v-if="rebootAsk" class="links">
        <button class="go" @click="confirmReboot">{{ t('确认重启') }}</button>
        <button @click="rebootAsk = false">{{ t('取消') }}</button>
      </div>
      <button v-else class="go" @click="rebootAsk = true">{{ t('重启') }}</button>
    </section>

    <section v-else-if="page === 'orders'" class="body">
      <p v-if="!orders.length" class="empty">{{ t('还没有充电记录') }}</p>
      <article v-for="(item, index) in orders" :key="index" class="card">
        <strong>{{ t('启动渠道') }} {{ t(orderStart(item.via)) }}</strong>
        <p class="note">{{ t('订单号') }} {{ item.id || '—' }}</p>
        <p class="note">User {{ item.user || '—' }}</p>
        <p class="note">{{ t('开始') }} {{ t(fmtUnix(item.start)) }}</p>
        <p class="note">{{ t('结束') }} {{ !item.end && (!item.stop || item.stop === 'NONE') ? t('未结束') : t(fmtUnix(item.end)) }}</p>
        <p class="note">{{ t('时长') }} {{ fmtDur(item.dur) }}</p>
        <p class="note">{{ t('电量') }} {{ (item.wh / 1000).toFixed(3) }} kWh</p>
        <p class="note">{{ t('最大电流记录') }} {{ (item.ca / 100).toFixed(2) }} A</p>
        <p class="note">{{ t('停止原因') }} {{ t(orderStop(item.stop)) }}</p>
      </article>
    </section>

    <section v-else-if="page === 'sched'" class="body">
      <div class="card">
        <small class="verkey">{{ t('当前预约') }}</small>
        <strong class="verval">{{ schedLabel }}</strong>
      </div>
      <div class="clockbox">
        <small>{{ t('系统时间') }}</small>
        <b>{{ t(clock) }}</b>
      </div>
      <p class="note">{{ t(schedNote) }}</p>
      <button class="card device" @click="openTz">
        <span><strong>{{ t('充电桩时区') }}</strong><small>{{ t('修改时区') }}</small></span>
        <em class="ver">{{ tzBrief }}</em>
      </button>
      <div class="links">
        <button :class="{ go: schedMode === 0 }" @click="pickSchedMode(0)">{{ t('关闭') }}</button>
        <button :class="{ go: schedMode === 1 }" @click="pickSchedMode(1)">{{ t('一次性') }}</button>
        <button :class="{ go: schedMode === 2 }" @click="pickSchedMode(2)">{{ t('每天') }}</button>
      </div>
      <p class="label">{{ t('开始时间') }}</p>
      <div class="pair">
        <input v-model="schedHour" class="field" inputmode="numeric" maxlength="2" :placeholder="t('时')" @input="schedDirty = true">
        <input v-model="schedMinute" class="field" inputmode="numeric" maxlength="2" :placeholder="t('分')" @input="schedDirty = true">
      </div>
      <button class="go save" :class="saveCls('sched')" :disabled="saveOff('sched')" @click="saveSched">{{ saveLbl('sched') }}</button>
      <p v-if="saveWhy('sched')" class="save-why" :class="saveTone('sched')">{{ saveWhy('sched') }}</p>
    </section>

    <section v-else-if="page === 'imax'" class="body">
      <p class="label">{{ t('最大电流 (A)') }}</p>
      <input v-model="imaxInput" class="field" inputmode="numeric" maxlength="2">
      <p class="note">{{ t(imaxNote) }}</p>
      <button class="go save" :class="saveCls('imax')" :disabled="saveOff('imax')" @click="saveImax">{{ saveLbl('imax') }}</button>
      <p v-if="saveWhy('imax')" class="save-why" :class="saveTone('imax')">{{ saveWhy('imax') }}</p>
    </section>

    <section v-else-if="page === 'plug'" class="body">
      <p v-if="plugDip" class="note">{{ t('拨码2 在 ON，即插即充强制打开。下面的开关要等拨码拨到 OFF 才生效。') }}</p>
      <p v-else class="note">{{ t('拨码2 在 OFF，由下面的开关决定。拨码拨到 ON 时会强制打开。') }}</p>
      <label class="row">
        <span>
          <strong>{{ plugDip ? t('App 开关') : t('即插即充') }}</strong>
          <small>{{ plugDip ? t('先记住。拨码2 拨到 OFF 后，按这个开关执行，断电后仍然有效') : t('打开后插枪即充电，断电后仍然有效。拨码2 拨到 ON 时强制打开') }}</small>
        </span>
        <input type="checkbox" :checked="plug" @change="setPlug($event.target.checked)">
      </label>
      <p class="note">{{ t(note) }}</p>
    </section>

    <section v-else-if="page === 'wifi'" class="body">
      <label class="row">
        <span>
          <strong>{{ t('开启 WiFi') }}</strong>
          <small>{{ t('关闭后不再连接热点，已保存的热点还在。OCPP 若开着会一起关掉。重新打开 WiFi 不会自动打开 OCPP') }}</small>
        </span>
        <input type="checkbox" :checked="wifiOn" @change="setWifiOn($event.target.checked)">
      </label>
      <p v-if="lteMaybe" class="note">{{ t('打开 WiFi 会关闭 4G') }}</p>
      <p class="label">{{ t('当前已配置') }}</p>
      <p class="wifi">{{ t(wifiSaved) }}</p>
      <p class="note">{{ t(wifi) }}</p>
      <p class="note">{{ t(wifiNote) }}</p>
      <button v-for="(ap, i) in aps" :key="i" class="card device" @click="pickAp(ap)">
        <strong>{{ ap.ssid || t('（无名称）') }}</strong>
        <em>{{ ap.rssi }}</em>
      </button>
      <button class="go" @click="scanWifi">{{ t('搜索热点') }}</button>
      <!-- 3.05：WiFi 的 IP 设置（wifi-ip.js）。老固件不回 WIPGET：只写一句固件不支持。 -->
      <p class="label">{{ t('IP 设置') }}</p>
      <p v-if="wipState === 'reading'" class="note">{{ t('正在读取 IP 设置') }}</p>
      <p v-else-if="wipState === 'silent'" class="note">{{ t('这台充电桩的固件还没有 IP 设置，升级固件后可以设置') }}</p>
      <template v-else-if="wipState === 'ok'">
        <div class="pair">
          <button :class="{ go: wipForm.mode === 'dhcp' }" :disabled="saveOff('wip')" @click="setWipMode('dhcp')">{{ t('自动获取（DHCP）') }}</button>
          <button :class="{ go: wipForm.mode === 'static' }" :disabled="saveOff('wip')" @click="setWipMode('static')">{{ t('手动设置') }}</button>
        </div>
        <!-- t439u：说明紧跟在两个选项下面（和 OCPP 页一样）；手动的四格是一张两列表，标签列宽 = 最长的标签。 -->
        <p class="note">{{ t('默认自动获取。只用于 WiFi 联网，断电后仍然有效。保存后充电桩会按新设置重新连接 WiFi') }}</p>
        <div v-if="wipForm.mode === 'static'" class="wip-grid">
          <label v-for="key in WIFI_IP_FIELDS" :key="key" class="wip-row">
            <span>{{ t(WIFI_IP_LABELS[key]) }}</span>
            <input v-model.trim="wipForm[key]" class="field" :class="{ bad: wipBad === key }" inputmode="decimal" maxlength="15"
                   autocomplete="off" spellcheck="false" dir="ltr" placeholder="0.0.0.0" @input="wipBad = ''">
          </label>
        </div>
        <button class="go save" :class="saveCls('wip')" :disabled="saveOff('wip')" @click="saveWip">{{ saveLbl('wip', t('保存 IP 设置')) }}</button>
        <p v-if="saveWhy('wip')" class="save-why" :class="saveTone('wip')">{{ saveWhy('wip') }}</p>
      </template>
    </section>

    <section v-else-if="page === 'pass'" class="body">
      <p class="label">{{ t('热点') }}</p>
      <p class="state small">{{ picked }}</p>
      <div v-if="wifiJoining" class="wait">
        <span class="spin"></span>
        <p>{{ t('正在连接热点，请稍后') }}</p>
      </div>
      <input v-model="password" class="field" type="password" :placeholder="t('密码')" maxlength="32" :disabled="wifiJoining">
      <p v-if="!wifiJoining" class="note">{{ t(wifiNote) }}</p>
      <button class="go save" :class="saveCls('wifi')" :disabled="wifiJoining || saveOff('wifi')" @click="joinWifi">{{ saveLbl('wifi', t('连接并保存')) }}</button>
      <p v-if="saveWhy('wifi')" class="save-why" :class="saveTone('wifi')">{{ saveWhy('wifi') }}</p>
    </section>

    <section v-else-if="page === 'cards'" class="body">
      <p class="note">{{ t(cardNote) }}</p>
      <button v-for="(item, index) in shownCards" :key="index" class="card device" @click="openCard(index)">
        <span><strong>{{ t('第 {n} 张', { n: index + 1 }) }}</strong></span>
        <em>{{ item || t('空') }}</em>
      </button>
    </section>

    <section v-else-if="page === 'cardedit'" class="body">
      <p class="label">{{ t('第 {n} 张', { n: cardIndex + 1 }) }}</p>
      <input v-model="cardInput" class="field" maxlength="10" :placeholder="t('卡号')">
      <p class="note">{{ t('最长 10 位，留空再保存就是删除这张卡') }}</p>
      <button class="go save" :class="saveCls('card')" :disabled="saveOff('card')" @click="saveCard">{{ saveLbl('card') }}</button>
      <p v-if="saveWhy('card')" class="save-why" :class="saveTone('card')">{{ saveWhy('card') }}</p>
    </section>

    <section v-else-if="page === 'ocpp'" class="body">
      <label class="row">
        <span>
          <strong>{{ t('开启 OCPP') }}</strong>
          <small>{{ t('关闭后不再连接服务器，已保存的地址还在') }}</small>
        </span>
        <input type="checkbox" :checked="ocppOn" @change="setOcppOn($event.target.checked)">
      </label>
      <!-- 3.05：默认系统 / 自定义平台（ocpp-mode.js）。默认系统不显示地址框，也不显示默认地址；
           老固件不回 OCPPMODEGET：写一句固件不支持，地址框照旧。 -->
      <p class="label">{{ t('OCPP 服务器') }}</p>
      <p v-if="ocppView.reading" class="note">{{ t('正在读取 OCPP 服务器类型') }}</p>
      <template v-if="ocppView.showMode">
        <div class="pair">
          <button :class="{ go: ocppMode === OCPP_MODE_DEFAULT }" :disabled="ocppModeBusy || basicBusy" @click="pickOcppMode(OCPP_MODE_DEFAULT)">{{ t('默认系统') }}</button>
          <button :class="{ go: ocppMode === OCPP_MODE_CUSTOM }" :disabled="ocppModeBusy || basicBusy" @click="pickOcppMode(OCPP_MODE_CUSTOM)">{{ t('自定义平台') }}</button>
        </div>
        <p class="note">{{ t(ocppMode === OCPP_MODE_CUSTOM ? '自定义平台：充电桩连接下面填写的地址' : '默认系统：充电桩自动连接默认平台，不用填写地址') }}</p>
        <p v-if="ocppModeNote" class="note">{{ t(ocppModeNote) }}</p>
      </template>
      <p v-if="ocppView.oldFw" class="note">{{ t('这台充电桩的固件还没有默认系统 / 自定义平台的选择，升级固件后可以选择') }}</p>
      <template v-if="ocppView.showUrl">
        <p class="label">{{ t('OCPP 地址') }}</p>
        <!-- t439u：长地址要整条看得见：多行框，按 “/” 或任意处换行、随内容变高；回车和粘贴进来的换行都去掉。 -->
        <textarea v-model="ocppUrl" class="field url-field" rows="3" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false"
                  :placeholder="t('ws(s)://主机/路径')" @keydown.enter.prevent></textarea>
      </template>
      <p v-if="ocppNoteShown" class="note">{{ t(ocppNoteShown) }}</p>
      <template v-if="ocppView.showUrl">
        <button class="go save" :class="saveCls('ocpp')" :disabled="saveOff('ocpp')" @click="saveOcpp">{{ saveLbl('ocpp') }}</button>
        <p v-if="saveWhy('ocpp')" class="save-why" :class="saveTone('ocpp')">{{ saveWhy('ocpp') }}</p>
      </template>
      <OcppBasic v-if="ocppModeState === 'ok' || ocppModeState === 'silent'" :lang="lang"
                 :ask="askScr" :supported="ocppModeState === 'ok'" @busy="basicBusy = $event" />
    </section>

    <section v-else-if="page === 'cfg'" class="body">
      <div class="times">
        <div>
          <small>{{ t('接地电压') }}</small>
          <strong>{{ earthLive }} V</strong>
        </div>
        <div>
          <small>{{ t('CP 电压') }}</small>
          <strong>{{ cpLive }} V</strong>
        </div>
      </div>
      <p class="note">{{ t(cfgNote) }}</p>
      <label class="label">{{ t('过压停止 (V)') }}</label>
      <input v-model="cfg.over" class="field" inputmode="decimal">
      <label class="label">{{ t('欠压停止 (V)') }}</label>
      <input v-model="cfg.under" class="field" inputmode="decimal">
      <p class="note">{{ t('A、B、C 三相分别判断，任一相高于过压值或低于欠压值就暂停充电。默认 253 和 207。欠压不低于 100，过压不超过 320，过压至少比欠压高 10。') }}</p>
      <label class="label">{{ t('接地故障 (V)') }}</label>
      <input v-model="cfg.earthMin" class="field" inputmode="decimal">
      <p class="note">{{ t('低于这个电压才记为接地故障。允许 50 到 250 V，默认 150。屏蔽接地后不判断。') }}</p>
      <label class="label">CP 12V/9V</label>
      <input v-model="cfg.ab" class="field" inputmode="decimal">
      <label class="label">CP 9V/6V</label>
      <input v-model="cfg.bc" class="field" inputmode="decimal">
      <label class="label">CP 6V/3V</label>
      <input v-model="cfg.cd" class="field" inputmode="decimal">
      <label class="label">CP 0V/-12V</label>
      <input v-model="cfg.ef" class="field" inputmode="decimal">
      <p v-if="maskDip" class="note">{{ t('印刷拨码1 上电为 ON，接地和漏电已强制屏蔽。下面的开关先记住，拨到 OFF 并重新上电后才生效。') }}</p>
      <p v-else class="note">{{ t('印刷拨码1 上电为 OFF。接地和漏电由下面的开关决定。拨到 ON 后要重新上电，才会强制屏蔽。') }}</p>
      <label class="row">
        <span>
          <strong>{{ t('屏蔽接地故障') }}</strong>
          <small>{{ t('拨码1 为 OFF 时生效。打开后不再判断接地，断电后仍然有效') }}</small>
        </span>
        <input v-model="cfg.earth" type="checkbox">
      </label>
      <label class="row">
        <span>
          <strong>{{ t('屏蔽漏电保护') }}</strong>
          <small>{{ t('拨码1 为 OFF 时生效。打开后漏电不再停止充电，断电后仍然有效') }}</small>
        </span>
        <input v-model="cfg.leak" type="checkbox">
      </label>
      <button class="go save" :class="saveCls('cfg')" :disabled="saveOff('cfg')" @click="saveCfg">{{ saveLbl('cfg') }}</button>
      <p v-if="saveWhy('cfg')" class="save-why" :class="saveTone('cfg')">{{ saveWhy('cfg') }}</p>
    </section>

    <section v-else-if="page === 'qr'" class="body">
      <p class="note">{{ t('打开后，还没开始充电时，首页右侧显示这个二维码。开始充电后恢复电压、电流、功率、电量和时长。关闭则不显示。断电后仍然有效。') }}</p>
      <label class="row">
        <span>
          <strong>{{ t('开启屏幕二维码') }}</strong>
          <!-- 固件 3.05.01 起留空显示 6 位 SN，老固件留空不显示：按版本选一句（scr-qr.js）。 -->
          <small>{{ t(qrEmptyHint(fw)) }}</small>
        </span>
        <input v-model="qrOn" type="checkbox">
      </label>
      <p class="label">{{ t('二维码内容') }}</p>
      <input v-model="qrText" class="field" maxlength="47" :placeholder="t('最长 47 个字符')">
      <p class="note">{{ t(qrNote) }}</p>
      <button class="go save" :class="saveCls('qr')" :disabled="saveOff('qr')" @click="saveQr">{{ saveLbl('qr') }}</button>
      <p v-if="saveWhy('qr')" class="save-why" :class="saveTone('qr')">{{ saveWhy('qr') }}</p>
    </section>

    <section v-else-if="page === 'ocfw'" class="body">
      <p class="note">{{ t('打开后，连上 OCPP 平台时 BootNotification 使用下面手填的版本号。这不改充电桩自己的固件版本。手填值和固件版本相同，或者关掉，就上报固件版本。断电后仍然有效。') }}</p>
      <label class="row">
        <span>
          <strong>{{ t('开启上报版本号') }}</strong>
          <small>{{ t('关掉就始终上报固件版本') }}</small>
        </span>
        <input v-model="ocfwOn" type="checkbox">
      </label>
      <p class="label">{{ t('OCPP固件版本显示号') }}</p>
      <input v-model="ocfwText" class="field" maxlength="20" :placeholder="t('例如 2.4.1')">
      <p class="note">{{ t(ocfwNote) }}</p>
      <button class="go save" :class="saveCls('ocfw')" :disabled="saveOff('ocfw')" @click="saveOcfw">{{ saveLbl('ocfw') }}</button>
      <p v-if="saveWhy('ocfw')" class="save-why" :class="saveTone('ocfw')">{{ saveWhy('ocfw') }}</p>
    </section>

    <section v-else-if="page === 'tz'" class="body">
      <div class="card clk">
        <small class="verkey">{{ t('充电桩当前时间') }}</small>
        <strong class="verval clkval">{{ clkShown.kind === 'notime' ? t('时间未同步') : clkShown.text }}</strong>
        <small v-if="clkOld && clkShown.kind === 'phone'" class="verkey">{{ t('充电桩固件低于 2.6.15，这里显示的是手机校给充电桩的时间。') }}</small>
        <small v-else-if="clkOld && clkShown.kind === 'none'" class="verkey">{{ t('充电桩固件低于 2.6.15，读不到充电桩的时间。') }}</small>
      </div>
      <p class="note">{{ t('点一个时区，直接保存到充电桩，断电后仍然有效。只改时区，不改充电桩的时间。') }}</p>
      <div class="card">
        <small class="verkey">{{ t('充电桩当前时区') }}</small>
        <strong class="verval">{{ tzBrief }}</strong>
        <small v-if="tzKnown && !tzListed" class="verkey">{{ t('当前时区不在列表里') }}</small>
      </div>
      <p v-if="saveWhy('tz')" class="save-why" :class="saveTone('tz')">{{ saveWhy('tz') }}</p>
      <div class="zones">
        <button v-for="zone in TZ_ZONES" :key="zone" class="zone save"
                :class="[{ on: tzKnown && zone === tzMin, busy: tzSaving && zone === tzPick }, zone === tzPick ? saveCls('tz') : '']"
                :disabled="tzSaving || saveOff('tz')" @click="pickZone(zone)">{{ zone === tzPick ? saveLbl('tz', tzLabel(zone), true) : tzLabel(zone) }}</button>
      </div>
      <p v-if="tzLegacy" class="note">{{ t('充电桩固件低于 2.6.14，时区和预约一起保存。') }}</p>
      <p v-if="tzFollowsPhone" class="note">{{ t('WiFi 和 OCPP 都关闭时，手机连着期间充电桩的时区会跟随手机的时区，这里选的会被改回去。') }}</p>
    </section>

    <section v-else-if="page === 'scrlang'" class="body">
      <p class="note">{{ t('点一种语言，直接保存到充电桩，屏幕首页马上换过去，断电后仍然有效。只改充电桩屏幕，不改这个 App 的语言。') }}</p>
      <div class="card">
        <small class="verkey">{{ t('充电桩屏幕当前语言') }}</small>
        <strong class="verval">{{ scrLangBrief }}</strong>
      </div>
      <p v-if="scrLangNote" class="note">{{ t(scrLangNote) }}</p>
      <div class="zones">
        <button v-for="item in SCREEN_LANGS" :key="item.id" class="zone save"
                :class="[{ on: scrLangKnown && item.id === scrLang, busy: scrLangSaving && item.id === scrLangPick }, item.id === scrLangPick ? saveCls('scrlang') : '']"
                :disabled="scrLangSaving || scrLangState !== 'ok' || saveOff('scrlang')" @click="pickScrLang(item.id)">{{ item.id === scrLangPick ? saveLbl('scrlang', item.name, true) : item.name }}</button>
      </div>
      <p v-if="saveWhy('scrlang')" class="save-why" :class="saveTone('scrlang')">{{ saveWhy('scrlang') }}</p>
      <p class="note">{{ t('设置、密码、键盘、时区、4G 和升级页一直是英文。') }}</p>
    </section>

    <section v-else-if="page === 'scrtheme'" class="body">
      <p class="note">{{ t('点一种颜色，直接保存到充电桩，屏幕马上换色，断电后仍然有效。只改充电桩屏幕的充电界面，不改这个 App 的颜色。') }}</p>
      <div class="card">
        <small class="verkey">{{ t('充电桩屏幕当前颜色') }}</small>
        <strong class="verval"><i v-if="scrThemeKnown" class="swatch" :style="{ background: screenThemeColor(scrTheme) }"></i>{{ scrThemeBrief }}</strong>
      </div>
      <p v-if="scrThemeNote" class="note">{{ t(scrThemeNote) }}</p>
      <div class="zones themes">
        <button v-for="item in SCREEN_THEMES" :key="item.id" class="zone theme save"
                :class="[{ on: scrThemeKnown && item.id === scrTheme, busy: scrThemeSaving && item.id === scrThemePick }, item.id === scrThemePick ? saveCls('scrtheme') : '']"
                :style="{ '--theme': item.color }"
                :disabled="scrThemeSaving || scrThemeState !== 'ok' || saveOff('scrtheme')" @click="pickScrTheme(item.id)">
          <template v-if="item.id === scrThemePick && saveOff('scrtheme')">{{ saveLbl('scrtheme', '', true) }}</template>
          <template v-else><i class="swatch"></i>{{ t(item.name) }}<template v-if="item.id === SCREEN_THEME_DEFAULT"> ({{ t('默认') }})</template></template>
        </button>
      </div>
      <p v-if="saveWhy('scrtheme')" class="save-why" :class="saveTone('scrtheme')">{{ saveWhy('scrtheme') }}</p>
      <p class="note">{{ t('密码、设置、键盘、时区、4G 和升级页不换颜色。充电桩的屏幕文件是旧版本时屏幕不会变色，颜色先存着，重新烧录屏幕文件后生效。') }}</p>
    </section>

    <section v-else-if="page === 'gbstop'" class="body">
      <label class="card toggle">
        <span>
          <strong>{{ t('开启严格模式') }}</strong>
          <small>{{ t('按 GB/T 18487.1-2023 的停止和故障时序') }}</small>
        </span>
        <input type="checkbox" :checked="gbStopOn" :disabled="gbStopSaving || gbStopState !== 'ok'"
               @change="setGbStop($event.target.checked)">
      </label>
      <p v-if="gbStopNote" class="note">{{ t(gbStopNote) }}</p>
      <p class="note">{{ t('打开后，充电桩按 GB/T 18487.1-2023 的停止和故障时序工作：停止充电时先把 CP 切到 +12 V，等车辆断开 S2 再断开接触器，最多等 6.5 秒；充电中 CP 异常或保护接地断开时，100 毫秒内断开接触器。关闭时（默认）一停止就立即断开接触器，CP 异常和保护接地断开按原来的时间断开（约 0.3 秒）。两种设置下，车辆暂停（CP 9 V）和拔枪都在 100 毫秒内断开，车辆再次请求时恢复充电。安全故障始终立即断开。断电后仍然有效。') }}</p>
    </section>

    <section v-else-if="page === 'phase'" class="body">
      <p class="note">{{ t('点单相或三相，直接保存到充电桩，断电后仍然有效。和充电桩屏幕设置第 3 页的 Power Model 是同一个设置。') }}</p>
      <div class="card">
        <small class="verkey">{{ t('充电桩当前相位') }}</small>
        <strong class="verval">{{ phaseBrief }}</strong>
      </div>
      <p v-if="phaseNote" class="note">{{ t(phaseNote) }}</p>
      <div class="pair">
        <button v-for="item in PHASES" :key="item.id" class="save" :class="[{ go: phaseKnown && item.id === phaseNow }, item.id === phasePick ? saveCls('phase') : '']"
                :disabled="phaseSaving || phaseState !== 'ok' || saveOff('phase')" @click="pickPhase(item.id)">{{ item.id === phasePick ? saveLbl('phase', t(item.name), true) : t(item.name) }}</button>
      </div>
      <p v-if="saveWhy('phase')" class="save-why" :class="saveTone('phase')">{{ saveWhy('phase') }}</p>
      <p class="note">{{ t('三相接线的充电桩要设成三相，L2、L3 才参与过压、欠压、过流和短路保护。正在充电时不能改相位，请先停止充电。') }}</p>
    </section>

    <section v-else-if="page === 'lte'" class="body">
      <p v-if="lteState === 'unsupported'" class="note">{{ t('充电桩固件不支持 4G，需要升级到 2.6.16 或更高') }}</p>
      <p v-else-if="lteState === 'silent'" class="note">{{ t('充电桩没有应答，请重新读取') }}</p>
      <p v-else-if="lteState !== 'ok'" class="note">{{ t('正在读取') }}</p>
      <label class="row">
        <span>
          <strong>{{ t('开启 4G') }}</strong>
          <small>{{ t('打开 4G 会关闭 WiFi 和遥测。4G、WiFi、遥测可以都关闭') }}</small>
        </span>
        <input type="checkbox" :checked="lteOn" :disabled="!lteReady || lteBusy" @change="setLteOn($event.target.checked)">
      </label>
      <p v-if="lteNote" class="note">{{ t(lteNote) }}</p>
      <p class="label">{{ t('APN 设置') }}</p>
      <div class="card lte-form">
        <small class="verkey">{{ t('协议') }}</small>
        <select v-model="lteApn.proto" class="field" :disabled="!lteReady || lteBusy" @change="lteApnDirty = true">
          <option v-for="item in LTE_PROTOS" :key="item.id" :value="String(item.id)">{{ item.name }}</option>
        </select>
        <small class="verkey">{{ t('APN 名称') }}</small>
        <input v-model="lteApn.apn" class="field" maxlength="32" autocapitalize="off" autocomplete="off" spellcheck="false" :disabled="!lteReady || lteBusy" @input="lteApnDirty = true">
        <small class="verkey">{{ t('账号') }}</small>
        <input v-model="lteApn.user" class="field" maxlength="32" autocapitalize="off" autocomplete="off" spellcheck="false" :disabled="!lteReady || lteBusy" @input="lteApnDirty = true">
        <small class="verkey">{{ t('密码') }}</small>
        <input v-model="lteApn.pass" class="field" :type="ltePassShow ? 'text' : 'password'" maxlength="32" autocapitalize="off" autocomplete="off" spellcheck="false" :disabled="!lteReady || lteBusy" @input="lteApnDirty = true">
        <label class="lte-show"><input v-model="ltePassShow" type="checkbox"><span>{{ t('显示密码') }}</span></label>
      </div>
      <button class="go save" :class="saveCls('apn')" :disabled="!lteReady || lteBusy || saveOff('apn')" @click="saveApn">{{ saveLbl('apn') }}</button>
      <p v-if="saveWhy('apn')" class="save-why" :class="saveTone('apn')">{{ saveWhy('apn') }}</p>
      <template v-if="lteReady">
        <p class="label">{{ t('状态信息') }}</p>
        <div class="card lte-stat">
          <p v-for="row in lteRows" :key="row.key"><small>{{ t(row.key) }}</small><b>{{ row.value }}</b></p>
        </div>
      </template>
      <button v-if="lteState === 'silent'" class="ghost" @click="startLtePage">{{ t('重新读取') }}</button>
    </section>

    <section v-else-if="page === 'modver'" class="body">
      <p class="note">{{ t('这是充电桩里的蓝牙/WiFi 模组自己报告的版本，充电桩上电时读出来保存着。') }}</p>
      <div v-for="item in modverItems" :key="item.key + item.value" class="card">
        <small class="verkey">{{ t(modverLabel(item.key)) }}</small>
        <strong class="verval">{{ item.value }}</strong>
      </div>
      <p class="note">{{ t(modverNote) }}</p>
      <button class="ghost" :disabled="modverState === 'asking'" @click="startModver(true)">{{ t('重新读取') }}</button>
    </section>

    <section v-else-if="page === 'ota'" class="body">
      <p class="note">{{ t('选择本机上的应用固件。发送前会先停充电，并在升级过程中暂停 WiFi 和 OCPP。整包 CRC 会先发给充电桩，收完再核对。重启后原来的配置还在。') }}</p>
      <input ref="firmwareInput" class="file" type="file" accept="*/*" @change="onFirmwareFile">
      <CloudFw kind="ac06" :disabled="otaBusy" :t="t" @loaded="onCloudFirmware">
        <button class="ghost" @click="pickFirmware">{{ t('选择固件文件') }}</button>
      </CloudFw>
      <div v-if="otaName" class="card">
        <strong>{{ otaName }}</strong>
        <p class="note">{{ t('大小') }} {{ otaSize }} {{ t('字节') }}</p>
        <p v-if="otaFileVer" class="note">{{ t('文件版本') }} {{ verLabel(otaFileVer) }}</p>
        <p v-if="otaFileLayout" class="note">{{ t('固件分区') }} {{ layoutLabel(otaFileLayout) }}</p>
        <p class="note">{{ t('整包 CRC') }} {{ otaCrc }}</p>
      </div>
      <div v-if="otaPhase === 'preparing' || otaPhase === 'ready' || otaPhase === 'prepfail'" class="card">
        <p class="note">{{ chargeQuiet ? t('充电已停止') : t('充电还未停止') }}</p>
        <p class="note">{{ wifiQuiet ? t('WiFi 已关闭') : t('WiFi 还未关闭') }}</p>
        <p class="note">{{ ocppQuiet ? t('OCPP 已关闭') : t('OCPP 还未关闭') }}</p>
      </div>
      <div v-if="otaPhase === 'sending' || otaPhase === 'done' || otaPhase === 'error'" class="ota-progress">
        <div class="ota-track"><div class="ota-fill" :style="{ width: otaPercent + '%' }"></div></div>
        <p class="note">{{ t('已发送 {done} / {total}', { done: otaDone, total: otaTotal }) }}</p>
        <p class="ota-time">{{ t('{m}分{s}秒', { m: otaMinutes, s: otaSeconds }) }}</p>
      </div>
      <p class="note">{{ t(otaNote, otaNoteVars) }}</p>
      <button v-if="otaPhase === 'downgrade'" class="go" @click="acceptDowngrade">{{ t('确认降级升级') }}</button>
      <button v-if="otaPhase === 'downgrade'" class="ghost" @click="cancelDowngrade">{{ t('取消') }}</button>
      <button v-if="otaPhase === 'file' || otaPhase === 'prepfail'" class="go" @click="beginUpgrade">{{ otaPhase === 'prepfail' ? t('重新检查') : t('开始升级') }}</button>
      <button v-if="otaPhase === 'ready'" class="go" @click="confirmUpgrade">{{ t('确认升级') }}</button>
    </section>

    <section v-else-if="page === 'telemetry'" class="body">
      <p class="note">{{ t('打开后，遥测串口每秒发送一帧遥测。关闭后，这路串口不再发送任何遥测数据。断电后仍然有效。') }}</p>
      <label class="row">
        <span>
          <strong>{{ t('开启遥测') }}</strong>
          <small>{{ t('关闭后上位机收不到状态') }}</small>
        </span>
        <input type="checkbox" :checked="telemetry" @change="setTelemetry($event.target.checked)">
      </label>
      <p v-if="lteMaybe" class="note">{{ t('打开遥测会关闭 4G') }}</p>
      <p class="note">{{ t(telemetryNote) }}</p>
    </section>

    <template v-if="layoutId === 'classic' || layoutId === 'cockpit' || layoutId === 'fresh' || layoutId === 'biz'">
    <nav v-if="tabBarOn" class="tabbar" role="tablist">
      <button v-for="item in TABS" :key="item.id" class="tab" :class="{ on: page === item.id }"
              role="tab" :aria-selected="page === item.id ? 'true' : 'false'" @click="goTab(item.id)">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path v-if="item.id === 'charge'" fill="currentColor" d="M13.2 2 4.5 13.4h6.2L9.8 22l8.7-11.4h-6.2L13.2 2z"/>
          <g v-else-if="item.id === 'sched'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3.5" y="5" width="17" height="15.5" rx="3"/>
            <path d="M3.5 10h17M8 3v4M16 3v4M12 13v3.2l2.2 1.4"/>
          </g>
          <path v-else fill="currentColor" d="M19.4 13.4a7.8 7.8 0 0 0 .1-1.4 7.8 7.8 0 0 0-.1-1.4l2-1.6-2-3.4-2.4 1a7.2 7.2 0 0 0-1.2-.7L15.2 3h-6.4L8.2 6a7.2 7.2 0 0 0-1.2.7l-2.4-1-2 3.4 2 1.6a7.8 7.8 0 0 0 0 2.8l-2 1.6 2 3.4 2.4-1a7.2 7.2 0 0 0 1.2.7L8.8 21h6.4l.6-2.9a7.2 7.2 0 0 0 1.2-.7l2.4 1 2-3.4-2-1.6zM12 15.2A3.2 3.2 0 1 1 12 8.8a3.2 3.2 0 0 1 0 6.4z"/>
        </svg>
        <span>{{ t(item.label) }}</span>
      </button>
    </nav>
    </template>
    <!-- t479u：联网卡长按后的动作菜单（底部弹出），和删除确认。点灰色背景等于取消。 -->
    <div v-if="page === 'scan' && iotMenu" class="iot-mask" @click.self="iotMaskTap">
      <div class="iot-sheet" role="dialog" aria-modal="true" :aria-label="t('联网充电桩')">
        <p class="iot-sheet-title"><bdi :dir="iotMenu.named ? 'auto' : 'ltr'">{{ iotMenu.title }}</bdi></p>
        <p v-if="iotMenu.named" class="iot-sheet-sub" dir="ltr">{{ iotMenu.sn }}</p>
        <button class="iot-act" @click="openIotEdit(iotMenu.sn)">{{ t('修改') }}</button>
        <button class="iot-act warn" @click="askIotRemove(iotMenu.sn)">{{ t('删除') }}</button>
        <button class="iot-act cancel" @click="closeIotMenu">{{ t('取消') }}</button>
      </div>
    </div>
    <div v-if="page === 'scan' && iotDrop" class="iot-mask center" @click.self="iotDrop = null">
      <div class="iot-confirm" role="alertdialog" aria-modal="true">
        <p class="iot-confirm-text">{{ t('从列表删除「{name}」？', { name: iotDrop.title }) }}</p>
        <p class="note">{{ t('只从这台手机的列表里删掉，不影响充电桩和服务器。以后可以再添加') }}</p>
        <div class="pair">
          <button class="go" @click="confirmIotRemove">{{ t('删除') }}</button>
          <button @click="iotDrop = null">{{ t('取消') }}</button>
        </div>
      </div>
    </div>
  </main>
  <!-- App 自己的更新：轻提示和弹窗。放在最外层，AC06 和 M01 的页面上都能出来。 -->
  <UpdateDialog ref="updRef" :t="t" />
</template>

<script setup>
import OcppBasic from "./OcppBasic.vue";
import { computed, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, watch } from "vue";
import PrivacyPolicy from "./PrivacyPolicy.vue";
import PinPad from "./PinPad.vue";
import SkinPicker from "./SkinPicker.vue";
import Ac06SkinScan from "./skins/Ac06SkinScan.vue";
import Ac06SkinCharge from "./skins/Ac06SkinCharge.vue";
import Ac06SkinMenu from "./skins/Ac06SkinMenu.vue";
import UpdateDialog from "./UpdateDialog.vue";
import CloudFw from "./CloudFw.vue";
import IotPile from "./IotPile.vue";
import { hasChosenSkin, markSkinPending, skinReturn, syncSkinFromStore, useSkin } from "./skin.js";
import { kindFor, loadKinds } from "./remote-fw.js";
import { ALIAS_MAX, acDisplayName, aliasOf, displayName, loadAliases, setAlias } from "./device-alias.js";
import {
  IOT_API_BASE, IOT_LIST_GAP_MS, IOT_NAME_MAX, IOT_POLL_TIMEOUT_MS, addPile, appVisibleNow, createPoller, iotPost, listBadge, loadPiles,
  onlineStates, pileLabel, removePile, reqOnline, savePiles, scanAdd, updatePile, watchAppVisible,
} from "./iot.js";
import { cancelScan, scanErrorText, startScan as startQrScan } from "./qr-scan.js";
import { flowNew, flowStep, isPinCommand, keyFromEvent, padReady, padShown, padValue, parsePinLine, pinChangeFwOk, pinEdit, rememberAfterPinset, rememberAfterSuperset, silentNote } from "./pin-pad.js";
import { languageFromTag, languages, translate } from "./i18n.js";
import { SAVE_IDLE, SAVE_SILENT, SAVE_TEXT, createSaveBtns, saveClass, saveLabel, saveLocked } from "./save-btn.js";
import { OTA_CHUNK, otaWindowFor, parseDataAck, sendOtaChunks } from "./ota-window.js";
import { FIRMWARE_MAX, firmwareLayout, layoutLabel, layoutMismatchNote, pileLayoutFrom } from "./fw-layout.js";
import { liveRssi, liveRssiPending, wifiStatusText } from "./wifi-rssi.js";
import { WIFI_IP_FIELDS, WIFI_IP_LABELS, blankWifiIp, parseWipLine, readWifiIp, saveWifiIp } from "./wifi-ip.js";
import {
  OCPP_MODE_CUSTOM, OCPP_MODE_DEFAULT, ocppPageView, ocppSaveCommands, parseOcppModeLine, readOcppMode,
  saveOcppMode,
} from "./ocpp-mode.js";
import { modverLabel, modverShort, parseModver, readModver } from "./modver.js";
import { LTE_PROTOS, apnCommand, apnError, lteCellText, lteExclusive, lteHomeText, lteRegLabel, lteSetCommand, lteSignalText, lteSimLabel, lteStateLabel, lteSupported, parseApn, parseLteAck, parseLteBrief, parseLteCell, parseLteStat, parseLteSwitch, pollLteStat, readApn, readLte, rereadSwitches, sendLteSet } from "./lte.js";
import { TZ_ZONES, parseSchedLine, parseTzAck, saveZone, tzIndex, tzLabel, tzSupported } from "./tz.js";
import { SCREEN_LANGS, parseScrLangAck, readScreenLang, saveScreenLang, screenLangName } from "./scrlang.js";
import {
  SCREEN_THEMES, SCREEN_THEME_DEFAULT, parseScrThemeAck, readScreenTheme, saveScreenTheme,
  screenThemeColor, screenThemeName,
} from "./scrtheme.js";
import { CLOCK_RESYNC_MS, CLOCK_RETRY_MS, chargerClock, parseTimeGet, readChargerTime, timeGetSupported } from "./charger-clock.js";
import { heartbeatCarriesTime, parseTimeAck, phoneTzMinutes, runTimeSync, zoneRereadDue } from "./time-sync.js";
import { AUTH_LOCK_SECONDS, authDecide, commandName, isOtaCommand, lockLeft, lockNote, parseAuthLine, pinOk, queueRefused, resendable } from "./auth.js";
import { TABS, isTabPage, langReturn, rootBack, subpageBack, tabBarShown, tabTitle } from "./tabs.js";
import {
  CARD_SLOTS, DEFAULT_OVER_V, DEFAULT_UNDER_V, IMPORT_MAX_BYTES, SECTIONS, blankBody, cardSlotsFor, cleanProfileName, defaultWithLte, exportFileName,
  exportText, hasSection, importText, makeProfile, ocppUrlOk, quietSkip, readPlan, sameSection, sectionSkip, splitCardLine,
  storedProfileOk, voltageLimitError, writePlan,
} from "./profile.js";
import { PHASES, parsePhaseLine, phaseName, readPhase, savePhase } from "./phase.js";
import {
  gbChargingState, liveGbStop, newStopGuard, parseGbStopLine, readGbStop, resetStopGuard, saveGbStop,
  stopLive, stopState, stopTap, stopView,
} from "./gbstop.js";
import {
  TOGGLE_GAP_MS, newToggleGuard, resetToggleGuard, toggleBlocked, toggleNextMs, toggleRelease, toggleTap,
} from "./charge-toggle-guard.js";
import { appVersionFull, appVersionLabel, resolveAppVersion } from "./app-version.js";
import { h5FooterLabel, h5Rev } from "./app-version.js";
import { h5RevLabel } from "./h5-update.js";
import M01App from "./m01/M01App.vue";
import { TYPE_AC06, TYPE_LABELS, TYPE_M01, TYPE_M02, TYPE_UNKNOWN, deviceType, isKnownType, isMotorcycle, needsSwitch, profileFor, rememberType, typeFromStatus } from "./devtype.js";
import { firmwareTypeError } from "./ota-guard.js";
import { qrEmptyHint } from "./scr-qr.js";
import { RELEASE_MS as SCAN_RELEASE_MS, createScanList } from "./scan-list.js";

const langIds = languages.map((item) => item.id);
function savedLang() {
  try {
    const saved = localStorage.getItem("ac06-lang");
    return langIds.indexOf(saved) >= 0 ? saved : "";
  } catch (e) {
    return "";
  }
}
function phoneLang() {
  let tag = "";
  try {
    const evc = window.EVC;
    if (evc && typeof evc.locale === "function") tag = evc.locale() || "";
  } catch (e) {}
  if (!tag) {
    try { tag = (navigator.language || ""); } catch (e) {}
  }
  return languageFromTag(tag);
}
const lang = ref(savedLang() || phoneLang());
const rtlIds = { ar: true, ur: true };
function applyDocLang(id) {
  const root = document.documentElement;
  root.lang = id === "zh" ? "zh-CN" : id;
  root.dir = rtlIds[id] ? "rtl" : "ltr";
}
applyDocLang(lang.value);
const currentLangName = computed(() => {
  const found = languages.find((item) => item.id === lang.value);
  return found ? found.name : "English";
});
const langFrom = ref("scan");
function openLang() {
  /* 三个标签首页上都能选语言，选完回到原来那个标签。 */
  langFrom.value = isTabPage(page.value) ? page.value : "scan";
  if (page.value === "menu") menuPull++;
  page.value = "lang";
}
/* 离开语言页：回到进来时的标签（还连着的话），否则回扫描页。 */
function leaveLang() {
  if (firstSkinPick.value) {
    page.value = "skin";
    return;
  }
  const target = langReturn(langFrom.value, linkReady.value);
  if (target === "scan") {
    page.value = "scan";
    startScan();
  } else {
    goTab(target);
  }
}
/* 合并后两种桩共用一个语言设置，存在原来 AC06 的键 ac06-lang 里（老用户的选择不丢）；
 * M01 模块在自己的语言页上选了，也走这里。 */
function storeLang(id) {
  if (langIds.indexOf(id) < 0) return false;
  lang.value = id;
  applyDocLang(id);
  try { localStorage.setItem("ac06-lang", id); } catch (e) {}
  return true;
}
function setLang(id) {
  if (!storeLang(id)) return;
  leaveLang();
}
function t(text, vars) {
  return translate(lang.value, text, vars);
}

/* 界面皮肤：8 套独立排版交互皮肤 × 每套专属 4 种配色（浅色在前，深色在后），默认超跑座舱 · 熔岩炭黑；首次启动先引导客户选择皮肤。 */
const { skinId, layoutId, skin: currentSkin, layout: currentLayout, theme: activeTheme, setSkin: applySkin, setLayout: applyLayout, markChosen } = useSkin();
syncSkinFromStore();
const firstSkinPick = ref(!hasChosenSkin());
if (firstSkinPick.value) markSkinPending();
const skinSummaryLabel = computed(() => t(currentLayout.value.name) + " · " + t(currentSkin.value.name));
const skinFrom = ref("scan");
function openSkin() {
  skinFrom.value = isTabPage(page.value) ? page.value : "scan";
  if (page.value === "menu") menuPull++;
  page.value = "skin";
}
function leaveSkin() {
  if (firstSkinPick.value) {
    confirmFirstSkin();
    return;
  }
  const target = skinReturn(skinFrom.value, linkReady.value, isTabPage);
  if (target === "scan") {
    page.value = "scan";
    startScan();
  } else {
    goTab(target);
  }
}
function pickSkin(id) {
  applySkin(id);
  if (!firstSkinPick.value) markChosen();
}
function pickLayout(id) {
  applyLayout(id);
  if (!firstSkinPick.value) markChosen();
}
function confirmFirstSkin() {
  applyLayout(layoutId.value);
  applySkin(skinId.value);
  markChosen();
  firstSkinPick.value = false;
  page.value = "scan";
  startScan();
}

const phases = ["L1", "L2", "L3"];
const page = ref(firstSkinPick.value ? "skin" : "scan");
const note = ref("准备扫描");
const scanning = ref(false);
const devices = ref([]);
const stateText = ref("正在连接");
const faultText = ref("");
const ocppText = ref("OCPP 未连接");
const ocppKind = ref("off");
const duration = ref("--:--:--");
const power = ref("—");
const energy = ref("0.000 kWh");
const fw = ref("—");
const earthLive = ref("—");
const cpLive = ref("—");
const clock = ref("时间未同步");
const volts = ref(["—", "—", "—"]);
const amps = ref(["—", "—", "—"]);
const wifi = ref("WiFi —");
const wifiSaved = ref("未配置热点");
const plug = ref(false);
const plugDip = ref(false);
const plugHold = ref(0);
const aps = ref([]);
const wifiNote = ref("");
const picked = ref("");
const password = ref("");
const ocppUrl = ref("");
/* OCPP 地址框（textarea，t439u）：地址里不能有换行，粘贴进来的换行当场去掉（回车在模板里已经拦了）。 */
watch(ocppUrl, (text) => {
  if (/[\r\n]/.test(text)) ocppUrl.value = text.replace(/[\r\n]+/g, "");
});
const ocppNote = ref("");
const cfgNote = ref("");
const cfg = reactive({ over: String(DEFAULT_OVER_V), under: String(DEFAULT_UNDER_V), ab: "", bc: "", cd: "", ef: "", earthMin: "150", earth: false, leak: false });
const maskDip = ref(false);
const imax = ref("32");
const imaxInput = ref("32");
const imaxNote = ref("6 到 32 安，默认 32。充电中修改后，方波马上按新电流发。断电后仍然有效。");
const tzMin = ref(480);
const tzKnown = ref(false);       /* 这次连接读到过桩的时区（SCHED 行） */
const schedMode = ref(0);
const schedHour = ref("8");
const schedMinute = ref("0");
const schedArmed = ref(0);
/* 桩里存着的预约（SCHED 行），首页和预约页顶上那一行按它显示。输入框里的是正在改的，
 * schedDirty：用户动过、还没保存。切到别的标签再回来，或者这期间又来了 SCHED 行，
 * 改了一半的不被桩里的值盖掉；保存成功或换了一台桩才清。 */
const schedSaved = reactive({ known: false, mode: 0, hour: "8", minute: "0", armed: 0 });
const schedDirty = ref(false);
const clockReady = ref(false);
const schedNote = ref("先连接 OCPP，等充电桩拿到服务器时间后才能预约。");
const orders = ref([]);
const telemetry = ref(false);
const linkAddr = ref("");
const gateState = ref("unknown");
const gateInput = ref("");
const gateSave = ref(true);
const gateAuto = ref(false);
const gateNote = ref("");
const gatePass = ref("");
const gateEnter = ref(false);
/* 2.7.2 的蓝牙鉴权（规则见 auth.js）。
 *   gateLockLeft    锁定还剩几秒，0 = 没有在倒计时。密码页的按钮和提示跟着它变。
 *   gateLockKnown   固件给了剩余秒数。没给（早期 2.7.2）就只说“稍后再试”，不倒计时。
 *   gateLockRetry   锁定结束后自动再试一次用的密码（锁定前没来得及核对的那一个）。
 *   gateReauth      正在悄悄重发 AUTH：桩那边把这条连接的鉴权作废了（蓝牙恢复流程、
 *                   模组换了连接），界面不动，通过后把被拒的命令补发。
 *   gateRefused     等着补发的命令；lastSent 是每个命令名最后发出去的那一条。 */
const gateLockLeft = ref(0);
const gateLockKnown = ref(false);
let gateLockUntil = 0;
let gateLockTimer = 0;
let gateLockRetry = "";
let gateReauth = false;
let gateReauthTries = 0;
let gateRefused = [];
const lastSent = {};
/* 密码页上那一行提示。倒计时走着的时候是“已锁定，N 秒后可以再试”；固件没给秒数时
 * gateNote 里就是“已锁定，请稍后再试”那一句。 */
const gateNoteShown = computed(() => {
  if (gateLockLeft.value > 0) {
    const shown = lockNote(gateLockLeft.value, true);
    return t(shown.text, shown.vars);
  }
  return t(gateNote.value);
});
const linkReady = ref(false);
const qrOn = ref(false);
const qrText = ref("");
const qrNote = ref("");
const ocfwOn = ref(false);
const ocfwText = ref("");
const ocfwNote = ref("");
const cards = ref(Array(CARD_SLOTS).fill(""));
/* 这台桩有几格卡：固件 2.6.4 起 10 格，更早 5 格。CARD 行里带了 5 个以上字段也说明是 10 格。 */
const cardWide = ref(false);
const cardSlots = computed(() => (cardWide.value ? CARD_SLOTS : cardSlotsFor(fw.value)));
const shownCards = computed(() => cards.value.slice(0, cardSlots.value));
const cardIndex = ref(0);
const cardInput = ref("");
const cardNote = ref("");
const telemetryNote = ref("");
const telemetryHold = ref(0);
const wifiOn = ref(false);
const wifiJoining = ref(false);
let wifiJoinTimer = 0;
let wifiJoinStart = 0;
let wifiJoinWanted = "";
const ocppOn = ref(false);
const wifiSwHold = ref(0);
const ocppSwHold = ref(0);
const netStopOn = ref(false);
const netStopSec = ref("60");
const netStopNote = ref("");
const netStopHold = ref(0);
const rebootAsk = ref(false);
const rebootNote = ref("");
const profiles = ref([]);
const profileAskId = ref("");
const profileDeleteId = ref("");
const profileNaming = ref("save");
const profileEditId = ref("");
const profileNameInput = ref("");
const profileNameNote = ref("");
const profileMode = ref("read");
const profileTitle = ref("");
const profileLog = ref([]);
const profileLogBox = ref(null);
const profileDone = ref(0);
const profileTotal = ref(0);
const profilePercent = ref(0);
const profileFinished = ref(false);
const profileDoneNote = ref("");
let profileRunId = 0;
/* 下发确认里的「同时下发 4G 开关」。每次打开确认都回到默认值：备份里 4G 开着时勾上，
 * 关着时不勾（defaultWithLte）。 */
const profileWithLte = ref(false);
/* 导出 / 导入（2.8.0）。 */
const exportAsk = ref(false);
const importInput = ref(null);
const profileFileNote = ref("");
const profileFileVars = ref(null);
const profileFileText = computed(() => {
  const vars = Object.assign({}, profileFileVars.value || {});
  if (vars.name) vars.name = t(vars.name);
  return t(profileFileNote.value, vars);
});
let wifiClosedOcpp = false;
/* 这次打开 WiFi（"wifi"）或遥测（"tel"）顺带关掉了 4G，保存成功的提示里要写上。 */
let lteClosedBy = "";
const schedLabel = computed(() => {
  if (!schedSaved.known) return "…";
  const hh = String(schedSaved.hour).padStart(2, "0");
  const mm = String(schedSaved.minute).padStart(2, "0");
  if (schedSaved.mode === 2) return t("每天") + " " + hh + ":" + mm;
  if (schedSaved.mode === 1 && schedSaved.armed) return t("一次性") + " " + hh + ":" + mm;
  if (schedSaved.mode === 1) return t("一次已执行");
  return t("未预约");
});
function pickSchedMode(mode) {
  schedMode.value = mode;
  schedDirty.value = true;
}

const pageTitle = computed(() => {
  if (page.value === "scan") return "选择充电桩";
  if (page.value === "iotadd") return "添加联网充电桩";
  if (page.value === "iotedit") return "修改联网充电桩";
  if (page.value === "rename") return "设备名称";
  if (page.value === "iot") return "联网充电桩";
  if (page.value === "iotset") return "设置";
  if (isTabPage(page.value)) return tabTitle(page.value);
  if (page.value === "authinfo") return "管理员密码";
  if (page.value === "imax") return "最大电流";
  if (page.value === "plug") return "即插即充";
  if (page.value === "wifi") return "WiFi 配网";
  if (page.value === "lte") return "4G 设置";
  if (page.value === "pass") return "填写密码";
  if (page.value === "ocpp") return "OCPP 服务器";
  if (page.value === "cards" || page.value === "cardedit") return "本地IC卡";
  if (page.value === "cfg") return "保护设置";
  if (page.value === "telemetry") return "遥测";
  if (page.value === "qr") return "屏幕二维码";
  if (page.value === "ocfw") return "OCPP上报版本号";
  if (page.value === "gate") return "管理员密码";
  if (page.value === "pinmenu") return "修改密码";
  if (page.value === "pinedit") return pinFlow.value.kind === "super" ? "修改超级密码" : "修改管理员密码";
  if (page.value === "privacy") return "隐私协议";
  if (page.value === "lang") return "语言";
  if (page.value === "skin") return firstSkinPick.value ? "欢迎使用 · 请选择皮肤" : "界面皮肤";
  if (page.value === "sched") return "预约充电";
  if (page.value === "orders") return "充电记录";
  if (page.value === "ota") return "固件升级";
  if (page.value === "modver") return "蓝牙WiFi版本";
  if (page.value === "tz") return "时区设置";
  if (page.value === "scrlang") return "屏幕语言";
  if (page.value === "scrtheme") return "屏幕颜色";
  if (page.value === "phase") return "相位";
  if (page.value === "gbstop") return "严格模式";
  if (page.value === "netstop") return "断网停充";
  if (page.value === "reboot") return "重启";
  if (page.value === "profiles") return "一键配置";
  if (page.value === "profileName") return profileNaming.value === "rename" ? "重命名" : "保存配置";
  if (page.value === "profileRun") return profileMode.value === "read" ? "读取配置" : "下发配置";
  return "充电";
});

function bridge() {
  return window.EVC || null;
}
function send(text) {
  const api = bridge();
  if (!api) return;
  /* 记下每个命令名最后发出去的那一条：桩回 "ACK <命令名> AUTH" 时知道该补发哪一条。 */
  if (resendable(text)) lastSent[commandName(text)] = String(text);
  api.send(text);
}
function startScan() {
  const api = bridge();
  if (!api || scanning.value) return;
  scanning.value = true;
  api.scan();
}
function scan() {
  const api = bridge();
  if (!api) {
    note.value = "请在手机 App 里打开";
    return;
  }
  scanning.value = !scanning.value;
  if (scanning.value) api.scan();
  else api.stopScan();
}
function restartApp() {
  const api = bridge();
  if (api && api.restart) api.restart();
}
/* ---- 蓝牙设备的别名（AC-70，device-alias.js）----
 * 只存在这台手机上（键是蓝牙地址），扫描列表和设置里显示别名；不发任何命令。M01 模块改了别名后，
 * 回到扫描页时这里重新读一次。 */
const aliases = ref({});
const renameInput = ref("");
function aliasStore() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch (e) { return null; }
}
function reloadAliases() {
  aliases.value = loadAliases(aliasStore());
}
function shownName(item) {
  return displayName(aliases.value, item);
}
/* linkItem 不是响应式的（下面的普通变量），换了连接的那一台时加一下这个数，让显示的名字跟着重算。 */
const linkAddrTick = ref(0);
const linkShownName = computed(() => (linkAddrTick.value >= 0 && linkItem ? displayName(aliases.value, linkItem, TYPE_AC06).name : ""));
const renameReal = computed(() => (linkAddrTick.value >= 0 && linkItem ? acDisplayName(linkItem.name) : ""));
function openRename() {
  reloadAliases();
  renameInput.value = linkItem ? aliasOf(aliases.value, linkItem.addr) : "";
  page.value = "rename";
}
/* 只存在手机上，不发命令：马上就知道成没成，结果写在按钮上，留在这一页。 */
function saveRename() {
  if (!linkItem || !saveBtns.begin("rename")) return;
  const got = setAlias(aliasStore(), aliases.value, linkItem.addr, renameInput.value);
  if (got.error) {
    saveBtns.fail("rename", "没有保存", got.error);
    return;
  }
  aliases.value = got.map;
  renameInput.value = aliasOf(got.map, linkItem.addr);
  linkAddrTick.value++;
  saveBtns.ok("rename");
}
watch(page, (now) => { if (now === "scan") reloadAliases(); });

/* ---- 联网充电桩（AC-69，iot.js、IotPile.vue）----
 * 扫描页上面一组手动添加的桩（存在 localStorage，App 重启还在），点开不走蓝牙。和蓝牙的 devices / scanList
 * 完全分开。在线标记（t476u）：扫描页正在显示、列表不空、App 在前台时串行轮询，一轮是一次批量
 * GetClientListInfo；有应答隔 IOT_LIST_GAP_MS（1 秒）再查，10 秒没应答立即再查，两轮不重叠（iot.js 的
 * createPoller）。离开扫描页、换到 M01 模块、切到后台就停，回来再开；添加桩后马上查一轮。 */
const iotPiles = ref([]);
const iotStates = ref({});
const iotInput = ref("");
const iotAddWhy = ref("");
const iotSn = ref("");
const iotAppShown = ref(true);
const iotRows = computed(() => {
  // 从联网桩设置返回时重读已选机型。旧列表会保存带广播前缀的 SN，接口和存储仍用原值。
  if (page.value !== "scan") return [];
  const kinds = loadKinds(iotStore());
  return iotPiles.value.map((item) => {
    const row = pileLabel(item);
    const label = kindFor(item.sn, kinds) === TYPE_AC06 ? acDisplayName(item.sn) : item.sn;
    return Object.assign(row, { label }, listBadge(iotStates.value[item.sn]));
  });
});
function iotStore() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch (e) { return null; }
}
/* 一轮：查列表上全部 SN 的在线。返回 iotPost 的结果，循环按它定下一轮。这一轮在路上时删掉的桩不再写回。 */
async function checkIotOnline() {
  const list = iotPiles.value;
  if (!list.length) return { status: 0, body: "", error: "unsupported" };   /* 没有桩：循环自己停 */
  const result = await iotPost(IOT_API_BASE, reqOnline(list), { timeoutMs: IOT_POLL_TIMEOUT_MS });
  const got = onlineStates(list, result);
  const keep = new Set(iotPiles.value.map((item) => item.sn));
  const next = Object.assign({}, iotStates.value);
  Object.keys(got).forEach((sn) => { if (keep.has(sn)) next[sn] = got[sn]; });
  iotStates.value = next;
  return result;
}
const iotListPoll = createPoller(checkIotOnline, IOT_LIST_GAP_MS);
const iotListWanted = computed(() =>
  page.value === "scan" && mod.value !== "m01" && iotPiles.value.length > 0 && iotAppShown.value);
function syncIotPoll() {
  if (iotListWanted.value) iotListPoll.start();
  else iotListPoll.stop();
}
function openIotAdd() {
  iotInput.value = "";
  iotAddWhy.value = "";
  iotScanWhy.value = "";
  iotScanRaw.value = "";
  stopScanForIot();
  page.value = "iotadd";
}
/* 手动添加和扫码添加都走这里：存起来、回扫描页、马上查一轮。 */
function commitIotAdd(list) {
  iotPiles.value = list;
  savePiles(iotStore(), list);
  leaveIot();
  if (iotListWanted.value) iotListPoll.kick();   /* 新加的桩马上查一轮（正在查的那轮回来后立即再查） */
}
function addIot() {
  const got = addPile(iotPiles.value, iotInput.value, Date.now());
  if (got.error) {
    iotAddWhy.value = got.error;
    return;
  }
  commitIotAdd(got.list);
}
/* ---- 扫码添加（t479u，qr-scan.js；取 SN 的规则在 iot.js 的 extractSn）----
 * 扫到合格、没重复的 SN：直接加进列表、回扫描页。取不到 / 重复 / 满了：留在添加页，SN 框填上取到的 SN，
 * 写明原因和扫到的原文。取消、没给权限、没有相机、老壳子：只写一句，不添加。 */
const iotScanBusy = ref(false);
const iotScanWhy = ref("");
const iotScanWarn = ref(false);
const iotScanRaw = ref("");
let iotScanId = "";
const IOT_SCAN_RAW_SHOWN = 80;
async function scanIotQr() {
  if (iotScanBusy.value) return;
  iotAddWhy.value = "";
  iotScanWhy.value = "";
  iotScanRaw.value = "";
  iotScanBusy.value = true;
  const run = startQrScan({
    labels: { title: t("扫码添加"), hint: t("把充电桩屏幕上的二维码放进框里"), cancel: t("取消"),
      tip: t("扫不出来？手机离屏幕 15～30 厘米，等画面清楚；也可以点取消，手动输入 SN") },   /* t489u：一直认不出时原生在屏上多写这一句 */
  });
  iotScanId = run.id;
  const got = await run.promise;
  if (iotScanId !== run.id) return;              /* 已经离开添加页（收起时回的 cancel） */
  iotScanId = "";
  iotScanBusy.value = false;
  if (page.value !== "iotadd") return;
  if (got.error) {
    iotScanWhy.value = scanErrorText(got.error);
    iotScanWarn.value = got.error !== "cancel";
    return;
  }
  const added = scanAdd(iotPiles.value, got.text, Date.now());
  if (!added.error) {
    commitIotAdd(added.list);
    return;
  }
  if (added.sn) iotInput.value = added.sn;
  iotScanWhy.value = added.error;
  iotScanWarn.value = true;
  const raw = got.text.trim();
  iotScanRaw.value = raw.length > IOT_SCAN_RAW_SHOWN ? raw.slice(0, IOT_SCAN_RAW_SHOWN) + "…" : raw;
}
/* 离开添加页时还开着扫码界面（Android 的系统返回先到页面时）：让原生收起来，结果不再用。 */
function dropIotScan() {
  if (!iotScanId) return;
  const id = iotScanId;
  iotScanId = "";
  iotScanBusy.value = false;
  cancelScan(id);
}
watch(page, (now) => {
  if (now !== "iotadd") dropIotScan();
  if (now !== "scan") { iotPressEnd(); iotMenu.value = null; iotDrop.value = null; }
});

/* ---- 联网卡长按菜单（t479u）----
 * 按住 IOT_PRESS_MS 不动才弹；手指移动超过 IOT_PRESS_SLOP 像素（在滑列表）、系统取消（滚动时指针被取消）、
 * 松手太早都不弹，松手太早照常当单击进详情。弹了以后紧跟着的那一下点击不进详情。只挂在联网卡上。 */
const IOT_PRESS_MS = 550;
const IOT_PRESS_SLOP = 10;
const IOT_TAP_AFTER_MS = 400;
const iotMenu = ref(null);          /* 菜单开着时是 pileLabel(这一台) */
const iotDrop = ref(null);          /* 删除确认开着时是 pileLabel(这一台) */
let iotPress = null;                /* { sn, x, y, timer } */
let iotPressFired = "";             /* 刚弹过菜单的那一台：下一下点击吞掉 */
let iotMenuAt = 0;
function iotPressStart(event, sn) {
  iotPressEnd();
  iotPressFired = "";
  iotPress = {
    sn, x: event && Number(event.clientX) || 0, y: event && Number(event.clientY) || 0,
    timer: setTimeout(() => {
      const press = iotPress;
      iotPress = null;
      if (!press || page.value !== "scan") return;
      iotPressFired = press.sn;
      openIotMenu(press.sn);
    }, IOT_PRESS_MS),
  };
}
function iotPressMove(event) {
  if (!iotPress || !event) return;
  const dx = (Number(event.clientX) || 0) - iotPress.x;
  const dy = (Number(event.clientY) || 0) - iotPress.y;
  if (dx * dx + dy * dy > IOT_PRESS_SLOP * IOT_PRESS_SLOP) iotPressEnd();
}
function iotPressEnd() {
  if (!iotPress) return;
  clearTimeout(iotPress.timer);
  iotPress = null;
}
/* 松手：没到时间就不弹了；弹过菜单的话，紧跟着的那一下点击（松手后马上来）吞掉，过一会儿就不再吞。 */
function iotPressUp() {
  iotPressEnd();
  if (!iotPressFired) return;
  const fired = iotPressFired;
  setTimeout(() => { if (iotPressFired === fired) iotPressFired = ""; }, IOT_TAP_AFTER_MS);
}
function iotTap(sn) {
  if (iotPressFired) {
    iotPressFired = "";
    return;
  }
  if (iotMenu.value || iotDrop.value) return;
  openIot(sn);
}
function iotItem(sn) {
  const item = iotPiles.value.find((x) => x.sn === sn);
  return item ? pileLabel(item) : null;
}
function openIotMenu(sn) {
  const item = iotItem(sn);
  if (!item) return;
  iotMenuAt = Date.now();
  iotDrop.value = null;
  iotMenu.value = item;
}
function closeIotMenu() {
  iotMenu.value = null;
}
/* 弹出来那一下松手不算点背景。 */
function iotMaskTap() {
  if (Date.now() - iotMenuAt < 400) return;
  closeIotMenu();
}
function askIotRemove(sn) {
  iotMenu.value = null;
  iotDrop.value = iotItem(sn);
}
function confirmIotRemove() {
  const item = iotDrop.value;
  iotDrop.value = null;
  if (item) dropIot(item.sn);
}
/* 修改页（iotedit）。 */
const iotEditOld = ref("");
const iotEditName = ref("");
const iotEditSn = ref("");
function openIotEdit(sn) {
  const item = iotPiles.value.find((x) => x.sn === sn);
  iotMenu.value = null;
  if (!item) return;
  iotEditOld.value = item.sn;
  iotEditName.value = item.name || "";
  iotEditSn.value = item.sn;
  stopScanForIot();
  page.value = "iotedit";
}
/* 存回 evc.iot.piles。改了 SN：状态表换键（旧的丢掉，新的等下一轮查），正停在这一台的 iotSn 跟着换，马上查一轮；
 * 只改名称：查询对象不变。 */
function saveIotEdit() {
  if (!saveBtns.begin("iotedit")) return;
  const old = iotEditOld.value;
  const got = updatePile(iotPiles.value, old, { sn: iotEditSn.value, name: iotEditName.value });
  if (got.error) {
    saveBtns.fail("iotedit", "没有保存", got.error);
    return;
  }
  saveBtns.ok("iotedit");                        /* 只存在手机上，马上就知道成了：回扫描页，列表上就是新的名称 / SN */
  iotPiles.value = got.list;
  savePiles(iotStore(), got.list);
  if (got.sn !== old) {
    const next = Object.assign({}, iotStates.value);
    delete next[old];
    iotStates.value = next;
    if (iotSn.value === old) iotSn.value = got.sn;
  }
  leaveIot();
  if (got.sn !== old && iotListWanted.value) iotListPoll.kick();
}
function openIot(sn) {
  stopScanForIot();
  iotSn.value = sn;
  page.value = "iot";
}
/* 在线桩页右上的齿轮（t442u）：进设置子页（远程升级）。返回回到在线桩页，不回扫描列表。 */
function openIotSet() {
  if (page.value === "iot" && iotSn.value) page.value = "iotset";
}
/* 从列表删一台（详情页「从列表删除」和扫描页长按菜单共用）：存回去，状态表也删掉，下一轮 GetClientListInfo 不再带它。 */
function dropIot(sn) {
  iotPiles.value = removePile(iotPiles.value, sn);
  savePiles(iotStore(), iotPiles.value);
  const next = Object.assign({}, iotStates.value);
  delete next[sn];
  iotStates.value = next;
}
function removeIot(sn) {
  dropIot(sn);
  leaveIot();
}
function leaveIot() {
  page.value = "scan";
  startScan();
}
/* 去联网充电桩的页面时停掉蓝牙扫描（回来再开），省电，也不让扫到的结果在后台刷列表。 */
function stopScanForIot() {
  const api = bridge();
  if (api && scanning.value) {
    scanning.value = false;
    try { api.stopScan(); } catch (e) {}
  }
}
/* mod 在后面才声明：监听放进 onMounted 里建（那时都有了），卸载时一起停。 */
let unwatchIotShown = () => {};
let unwatchIotWanted = () => {};

onMounted(() => {
  reloadAliases();
  syncSkinFromStore();
  iotPiles.value = loadPiles(iotStore());
  const iotWin = typeof window !== "undefined" ? window : null;
  iotAppShown.value = appVisibleNow(iotWin);
  unwatchIotShown = watchAppVisible(iotWin, (shown) => { iotAppShown.value = shown; });
  unwatchIotWanted = watch(iotListWanted, syncIotPoll);
  syncIotPoll();
  profiles.value = loadProfiles();
  if (!savedLang()) lang.value = phoneLang();
  applyDocLang(lang.value);
  if (page.value === "scan") startScan();
});
/* ---- 合并后：扫描页的卡片按类型（devtype.js）交给 AC06 或 M01 模块 ----
 * mod：现在用哪个模块的页面，"" 是 AC06（就是这个文件里原来的页面），"m01" 是 m01/M01App.vue。
 * 连上后手机那一层看第一行状态报 {t:"kind"}（这里也自己看一遍行），和点的时候猜的不一样就
 * 记住、断开、交给对的模块重新连。 */
const mod = ref("");
const m01Ref = ref(null);
const motorType = ref(TYPE_M01);  /* M01、M02 复用同一个页面模块，机型独立。 */
const scanWarn = ref("");
const typeTick = ref(0);
/* 扫描列表的先后：见 scan-list.js。手指按在列表上（指针或触摸，滚动时指针会先被取消、触摸还在）
 * 行不动；两样都松开后过一小会儿（点击已经处理完）再按回差重排一次。 */
const scanList = createScanList();
const scanHeld = { p: false, t: false };
let scanReleaseTimer = null;
function scanHold(kind) {
  scanHeld[kind] = true;
  if (scanReleaseTimer) { clearTimeout(scanReleaseTimer); scanReleaseTimer = null; }
  scanList.hold(Date.now());
}
function scanRelease(kind) {
  scanHeld[kind] = false;
  if (scanHeld.p || scanHeld.t) return;
  scanList.release(Date.now());
  if (scanReleaseTimer) clearTimeout(scanReleaseTimer);
  scanReleaseTimer = setTimeout(() => {
    scanReleaseTimer = null;
    devices.value = scanList.rows(Date.now());
  }, SCAN_RELEASE_MS + 20);
}
const scanRows = computed(() => {
  typeTick.value;
  return devices.value.map((item) => Object.assign({}, item, { type: deviceType(item) }));
});
let linkItem = null;          /* 这次连的是哪一台（{ name, addr }） */
let linkKind = "";            /* 这次连接认出来的类型，认出来之前是 "" */
let probing = null;           /* 认不出名字的桩：先连上看状态行，{ item, timer } */
let switching = null;         /* 正在换模块：{ type, item, opts, timer } */
let settling = false;         /* 断开以后、重新连之前，手机那一层还会报几条，不交给页面 */
let switchAbort = false;      /* 换模块的半路上按了系统返回：不再重连，收拾完留在扫描页 */
let noteAfterDrop = "";       /* 下一条“蓝牙已断开”换成这一句 */
const PROBE_MS = 10000;
function setProfile(type) {
  const api = bridge();
  if (api && typeof api.setProfile === "function") {
    try { api.setProfile(profileFor(type)); } catch (e) {}
  }
}
function connect(item) {
  scanWarn.value = "";
  linkItem = { name: item.name || "", addr: item.addr || "" };
  linkAddrTick.value++;
  linkKind = "";
  const type = deviceType(item);
  if (isMotorcycle(type)) {
    openM01(linkItem, null, type);
    return;
  }
  if (type === TYPE_UNKNOWN) {
    probe(linkItem);
    return;
  }
  setProfile(TYPE_AC06);
  connectAc06(item);
}
async function openM01(item, opts, type) {
  scanning.value = false;
  linkItem = item;
  linkAddrTick.value++;
  linkKind = "";
  motorType.value = type;
  setProfile(type);
  mod.value = "m01";
  await nextTick();
  if (m01Ref.value) m01Ref.value.connect(item, opts);
}
/* M01 模块断开了：回扫描页。并充切换后桩在重启，模块留的那一行提示照旧显示。 */
function onM01Exit(info) {
  mod.value = "";
  page.value = "scan";
  note.value = (info && info.note) || "蓝牙已断开";
  scanWarn.value = (info && info.warn) || "";
  setProfile(TYPE_AC06);
  startScan();
}
function probe(item) {
  scanning.value = false;
  setProfile(TYPE_AC06);
  page.value = "scan";
  note.value = "正在连接，识别充电桩类型";
  const timer = setTimeout(() => {
    if (!probing || probing.timer !== timer) return;
    probing = null;
    noteAfterDrop = "没有识别出充电桩类型，请重试";
    bridge().disconnect();
  }, PROBE_MS);
  probing = { item, timer };
  bridge().connect(item.addr);
}
/* 认出类型（手机那一层的 {t:"kind"}，或者这里自己看到的第一行状态）。 */
function onKind(type) {
  if (!isKnownType(type) || !linkItem || switching || settling) return;
  if (linkKind === type) return;
  /* 原生壳只报分帧协议。随后完整的 SYS 可以原地更正 M 系列机型，无需重连。 */
  if (linkKind && !(isMotorcycle(linkKind) && isMotorcycle(type))) return;
  if (isMotorcycle(type)) motorType.value = type;
  linkKind = type;
  if (rememberType(linkItem.addr, type)) typeTick.value++;
  if (probing) {
    clearTimeout(probing.timer);
    const item = probing.item;
    probing = null;
    startSwitch(type, item, null);
    return;
  }
  const routed = mod.value === "m01" ? TYPE_M01 : TYPE_AC06;
  if (!needsSwitch(routed, type)) return;
  /* AC06 的密码页上输过的密码带过去（M01 也是 6 位数字）。 */
  const opts = routed === TYPE_AC06 && /^\d{6}$/.test(gatePass.value) ? { pin: gatePass.value, save: gateSave.value } : null;
  startSwitch(type, linkItem, opts);
}
function startSwitch(type, item, opts) {
  if (mod.value !== "m01") quietAc06();
  page.value = "scan";
  note.value = type === TYPE_M02 ? "这是摩托车充电桩 M02，正在切换"
    : type === TYPE_M01 ? "这是摩托车充电桩 M01，正在切换" : "这是 AC Charger，正在切换";
  const timer = setTimeout(finishSwitch, 2500);
  switching = { type, item, opts, timer };
  settling = true;
  switchAbort = false;
  bridge().disconnect();
}
function finishSwitch() {
  const s = switching;
  if (!s) return;
  switching = null;
  clearTimeout(s.timer);
  if (mod.value === "m01" && !isMotorcycle(s.type)) mod.value = "";
  /* 等手机那一层把上一条连接收拾完再连。 */
  setTimeout(() => {
    settling = false;
    if (switchAbort) {
      /* 半路上按了系统返回（evcTryBack）：已经断开了，不再连，留在扫描页。 */
      switchAbort = false;
      mod.value = "";
      page.value = "scan";
      note.value = "蓝牙已断开";
      setProfile(TYPE_AC06);
      startScan();
      return;
    }
    if (isMotorcycle(s.type)) {
      openM01(s.item, s.opts, s.type);
      return;
    }
    linkKind = "";
    linkItem = s.item;
    linkAddrTick.value++;
    setProfile(TYPE_AC06);
    connectAc06(s.item, s.opts);
  }, 500);
}
/* 不断开蓝牙、不扫描，只把 AC06 这一边的连接状态清掉（换到 M01 模块之前）。 */
function quietAc06() {
  stopTimeSync();
  wifiJoinWanted = "";
  stopWifiJoin("");
  linkReady.value = false;
  fw.value = "—";
  resetGateSession();
  stopGateLock();
  gateState.value = "unknown";
  gateEnter.value = false;
  gateAuto.value = false;
}
function connectAc06(item, opts) {
  scanning.value = false;
  linkAddr.value = item.addr || "";
  resetGateSession();
  stopGateLock();
  gateState.value = "need";
  gatePass.value = "";
  gateEnter.value = true;
  gateInput.value = "";
  gateSave.value = true;
  resetCharge();
  if (opts && /^\d{6}$/.test(opts.pin || "")) {
    gateAuto.value = false;
    gatePass.value = String(opts.pin);
    gateSave.value = opts.save !== false;
    gateNote.value = "正在连接并核对";
    page.value = "gate";
    bridge().connect(item.addr);
    return;
  }
  const saved = savedGate();
  if (/^\d{6}$/.test(saved)) {
    gateAuto.value = true;
    gatePass.value = saved;
    note.value = "正在连接并核对已保存的密码";
    page.value = "scan";
    bridge().connect(item.addr);
    return;
  }
  gateAuto.value = false;
  page.value = "gate";
  gateNote.value = "请输入充电桩屏幕上的 6 位管理员密码";
}
function gateKey() {
  return "ac06-gate:" + linkAddr.value;
}
function savedGate() {
  if (!linkAddr.value) return "";
  const api = bridge();
  if (api && api.loadGate) {
    try {
      const pin = api.loadGate(linkAddr.value) || "";
      if (/^\d{6}$/.test(pin)) return pin;
    } catch (e) {}
  }
  try {
    return localStorage.getItem(gateKey()) || "";
  } catch (e) {
    return "";
  }
}
function rememberGate(pass) {
  if (!linkAddr.value || !/^\d{6}$/.test(pass)) return;
  const api = bridge();
  if (api && api.saveGate) {
    try { api.saveGate(linkAddr.value, pass); } catch (e) {}
  }
  try { localStorage.setItem(gateKey(), pass); } catch (e) {}
}
function forgetGate() {
  if (!linkAddr.value) return;
  const api = bridge();
  if (api && api.saveGate) {
    try { api.saveGate(linkAddr.value, ""); } catch (e) {}
  }
  try { localStorage.removeItem(gateKey()); } catch (e) {}
}
function sendAuth(pass, enterAfter) {
  gatePass.value = pass;
  gateEnter.value = !!enterAfter;
  gateState.value = "checking";
  send("AUTH\t" + pass);
}
/* ---- 2.7.2：锁定倒计时、恢复后悄悄重新核对（auth.js） ---- */
function stopGateLock() {
  if (gateLockTimer) clearInterval(gateLockTimer);
  gateLockTimer = 0;
  gateLockUntil = 0;
  gateLockLeft.value = 0;
  gateLockKnown.value = false;
  gateLockRetry = "";
}
function gateLockTick() {
  gateLockLeft.value = gateLockKnown.value ? lockLeft(gateLockUntil, Date.now()) : 0;
  if (Date.now() < gateLockUntil) return;
  /* 到点了。锁定前没来得及核对的密码自动再试一次；没有就请用户重新输入。 */
  const retry = gateLockRetry;
  stopGateLock();
  if (page.value !== "gate" || gateState.value === "ok") return;
  if (pinOk(retry) && linkReady.value) {
    gateNote.value = "锁定已解除，正在核对密码";
    sendAuth(retry, true);
  } else {
    gateNote.value = "锁定已解除，请重新输入密码";
  }
}
function startGateLock(seconds, retryPass) {
  stopGateLock();
  gateLockKnown.value = seconds !== null;
  gateLockUntil = Date.now() + (seconds === null ? AUTH_LOCK_SECONDS : seconds) * 1000;
  gateLockRetry = pinOk(retryPass) ? String(retryPass) : "";
  gateLockLeft.value = gateLockKnown.value ? lockLeft(gateLockUntil, Date.now()) : 0;
  gateLockTimer = setInterval(gateLockTick, 250);
}
function resetGateSession() {
  /* 换了一条连接（或者断开了）：上一条连接上的重发次数、补发清单都不带过来。 */
  gateReauth = false;
  gateReauthTries = 0;
  gateRefused = [];
  Object.keys(lastSent).forEach((name) => { delete lastSent[name]; });
}
/* 一行是不是鉴权应答；是的话在这里办完，返回 true。放在 applyLine 最前面：
 * "ACK TIMESET AUTH"、"ACK LTESET AUTH" 这些行后面各有各的解析，轮不到 applyAck。 */
function applyAuthLine(line) {
  const reply = parseAuthLine(line);
  if (!reply) return false;
  const step = authDecide(reply, {
    state: gateState.value,
    reauth: gateReauth,
    pass: gatePass.value,
    saved: savedGate(),
    tries: gateReauthTries,
  });
  if (step.action === "enter") {
    stopGateLock();
    gateState.value = "ok";
    gateAuto.value = false;
    if (gateSave.value) rememberGate(gatePass.value);
    else forgetGate();
    gateInput.value = "";
    gateEnter.value = false;
    page.value = "charge";
    send("SCHEDGET");
    send("TELGET");
    startTimeSync();
    return true;
  }
  if (step.action === "resume") {
    /* 悄悄重发的那一次通过了：界面留在原来的页，把被拒的命令补发。 */
    const again = gateRefused;
    gateRefused = [];
    gateReauth = false;
    stopGateLock();
    gateState.value = "ok";
    gateEnter.value = false;
    if (note.value === "连接已恢复，正在重新核对密码") note.value = "状态已更新";
    again.forEach((text) => send(text));
    startTimeSync();
    return true;
  }
  if (step.action === "reauth" || step.action === "wait") {
    /* 桩说这条连接还没通过 AUTH：这条命令没有执行。记下来，通过后补发。 */
    if (lastSent[step.cmd]) gateRefused = queueRefused(gateRefused, lastSent[step.cmd]);
    if (step.action === "reauth") {
      gateReauth = true;
      gateReauthTries++;
      if (page.value === "charge") note.value = "连接已恢复，正在重新核对密码";
      sendAuth(step.pass, false);
    }
    /* 升级流程在等自己的应答：让它看到这一行，按发送失败处理。 */
    if (isOtaCommand(step.cmd) && typeof otaWait === "function") otaWait(line);
    /* 改密码在等自己的应答：这一次没改成（PINSET / SUPERSET 不补发，见 auth.js 的 resendable）。 */
    if (isPinCommand(step.cmd) && typeof pinWait === "function") pinWait(line);
    return true;
  }
  if (step.action === "ask") {
    gateReauth = false;
    gateRefused = [];
    gateState.value = "need";
    gateAuto.value = false;
    gateEnter.value = false;
    if (page.value !== "gate") {
      /* 已经在密码页上就不动：用户可能正输到一半。 */
      gateInput.value = "";
      page.value = "gate";
      gateNote.value = "请输入充电桩屏幕上的 6 位管理员密码";
    }
    return true;
  }
  if (step.action === "wrong") {
    gateReauth = false;
    gateRefused = [];
    stopGateLock();
    gateState.value = "need";
    gateAuto.value = false;
    forgetGate();
    gateEnter.value = false;
    gateInput.value = "";
    gateSave.value = true;
    page.value = "gate";
    gateNote.value = "密码不对。请输入屏幕上现在的管理员密码";
    return true;
  }
  if (step.action === "locked") {
    /* 已锁定：不是这个密码不对（锁着的时候输对了也是这一行），记住的密码不删。 */
    gateReauth = false;
    gateRefused = [];
    gateState.value = "need";
    gateAuto.value = false;
    gateEnter.value = false;
    page.value = "gate";
    gateNote.value = "输错次数太多，已锁定。请稍后再试";
    startGateLock(step.seconds, step.retry ? gatePass.value : "");
    return true;
  }
  return false;
}
function trySavedGate() {
  const saved = savedGate();
  if (!/^\d{6}$/.test(saved)) {
    gateState.value = "need";
    return;
  }
  sendAuth(saved, false);
}
function disconnect() {
  bridge().disconnect();
}
function back() {
  if (page.value === "iotset") {
    page.value = "iot";
    return;
  }
  if (page.value === "iot" || page.value === "iotadd" || page.value === "iotedit") {
    leaveIot();
    return;
  }
  if (page.value === "pass") {
    stopWifiJoin("");
    wifiJoinWanted = "";
    page.value = "wifi";
    return;
  }
  if (wifiJoining.value) return;
  if (page.value === "privacy") {
    if (privacyFrom.value === "menu" && linkReady.value) {
      goTab("menu");
    } else {
      page.value = "scan";
      startScan();
    }
  }
  else if (page.value === "lang") leaveLang();
  else if (page.value === "skin") leaveSkin();
  else if (page.value === "gate") {
    gateEnter.value = false;
    bridge().disconnect();
    page.value = "scan";
  }
  else if (page.value === "cardedit") page.value = "cards";
  else if (page.value === "pinedit") {
    /* 命令已经发出去、还没等到应答：不走开，免得桩改成了而手机上记住的还是旧的。最多等 5 秒。 */
    if (pinFlow.value.stage === "sending") return;
    if (pinFlow.value.stage === "warn") pinAct({ t: "warn-cancel" });
    else {
      resetPin();
      page.value = "pinmenu";
    }
  }
  else if (page.value === "ota") {
    otaRun++;
    stopOtaClock();
    if (otaPhase.value === "preparing" || otaPhase.value === "ready" ||
        otaPhase.value === "prepfail" || otaPhase.value === "sending") {
      send("OTAABORT");
    }
    linkFast(false);
    goTab(subpageBack(tab.value));
  }
  else if (page.value === "profileRun") {
    profileRunId++;
    profileFinished.value = false;
    page.value = "profiles";
  }
  else if (page.value === "profileName") {
    page.value = "profiles";
  }
  else if (page.value === "profiles") {
    profileAskId.value = "";
    profileDeleteId.value = "";
    goTab(subpageBack(tab.value));
  }
  else if (rootBack(page.value)) goTab(rootBack(page.value));
  else goTab(subpageBack(tab.value));
}
/* 手机侧滑和返回键（Android 的 dispatchSystemBack、iOS 的左边缘右滑都调这里）。返回 false 只有
 * 一种情况：停在扫描列表上、什么都没连，Android 这时退出应用，iOS 什么也不做。其余都返回 true：
 *   立即充电页        和「断开蓝牙」一样 disconnect()，手机那一层报 page "scan" 后回到扫描列表
 *   预约、设置两个标签 回立即充电（不断开），再按一次才断开
 *   密码页            back() 断开回扫描列表
 *   其余页面          与「返回」相同，回上一级
 * 扫描页上其实还连着的几种（认类型、核对已保存的密码、换模块）也不退出应用：断开，留在扫描列表。 */
window.evcTryBack = function () {
  /* 正在换模块：已经在断开了，不再发一次；记下来，收拾完不重连（见 finishSwitch）。 */
  if (switching || settling) {
    switchAbort = true;
    return true;
  }
  /* M01 模块还没挂上（openM01 的 nextTick 之前）：不退出应用，这一下不管。 */
  if (mod.value === "m01") return m01Ref.value ? m01Ref.value.tryBack() : true;
  /* 认类型的那一次连接：不等了，断开。 */
  if (probing) {
    clearTimeout(probing.timer);
    probing = null;
    disconnect();
    return true;
  }
  /* 首次启动选肤引导：在语言页按返回回到皮肤选择页；在皮肤选择页按系统返回直接交给系统退出，不允许绕过确认。 */
  if (firstSkinPick.value) {
    if (page.value === "lang") {
      page.value = "skin";
      return true;
    }
    return !firstSkinPick.value;
  }
  /* t479u：扫描页上联网卡的动作菜单、删除确认开着：先关掉它，不退出应用。 */
  if (page.value === "scan" && (iotMenu.value || iotDrop.value)) {
    iotMenu.value = null;
    iotDrop.value = null;
    return true;
  }
  if (page.value === "scan") {
    /* 用已保存的密码连接、核对时页面还停在扫描页，其实连着：断开，不退出应用。 */
    if (!linkReady.value) return false;
    disconnect();
    return true;
  }
  if (page.value === "charge") {
    disconnect();
    return true;
  }
  back();
  return true;
};
function submitGate() {
  const pass = String(gateInput.value || "");
  if (gateLockLeft.value > 0) return;         /* 锁着：等倒计时走完 */
  if (!/^\d{6}$/.test(pass)) {
    gateNote.value = "请输入 6 位数字";
    return;
  }
  stopGateLock();                             /* 用户自己输了新的：不再自动重试旧的 */
  gatePass.value = pass;
  gateEnter.value = true;
  gateNote.value = "正在连接并核对";
  if (linkReady.value) {
    sendAuth(pass, true);
    return;
  }
  if (gateState.value === "checking") return;
  bridge().connect(linkAddr.value);
}
/* 密码页的数字键盘（PinPad.vue）：gateInput 还是那一串数字，只是不再由输入框来改。
 * 从不满 6 位输到满 6 位的那一下自动核对；锁定期间 submitGate 自己不发。 */
function gatePadKey(key) {
  if (page.value !== "gate") return;
  const before = String(gateInput.value || "");
  const next = pinEdit(before, key);
  gateInput.value = next;
  if (next.length === 6 && before.length < 6) submitGate();
}
/* ---- 修改密码 / 超级密码（pin-pad.js） ----
 *   pinState         idle / reading / ok（桩回了 SUPERGET，可以改）/ old（不回，固件太旧）/
 *                    silent（不回，但固件版本够：多半是这一下没收到，可以重试）
 *   pinSuperCustom   桩说超级密码已经改过（不是默认值）
 *   pinFlow          输两遍、警告、等应答的流程（flowNew / flowStep）
 * 新密码只在 pinFlow 里，改完（或者走开）就清掉；不进 lastSent，不显示，不写日志。 */
const pinState = ref("idle");
const pinSuperCustom = ref(false);
const pinMenuNote = ref("");
const pinMenuVars = ref(null);
const pinFlow = ref(flowNew("user"));
const pinShown = computed(() => padShown(pinFlow.value.pad));
const pinReady = computed(() => padReady(pinFlow.value.pad));
let pinWait = null;
let pinRun = 0;
function askPin(command, accept, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (pinWait === finish) pinWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!accept(line)) return false;
      clearTimeout(timer);
      pinWait = null;
      resolve(line);
      return true;
    }
    pinWait = finish;
    send(command);
  });
}
function resetPin() {
  pinRun += 1;
  pinWait = null;
  pinFlow.value = flowNew("user");
}
function openPinMenu() {
  menuPull++;
  resetPin();
  page.value = "pinmenu";
  probePin();
}
async function probePin() {
  const token = ++pinRun;
  const alive = () => token === pinRun && linkReady.value && page.value === "pinmenu";
  const isSuper = (line) => { const got = parsePinLine(line); return got !== null && got.kind === "super"; };
  pinState.value = "reading";
  pinMenuNote.value = "正在读取";
  pinMenuVars.value = null;
  let got = null;
  for (let attempt = 0; attempt < 2 && got === null; attempt++) {
    got = parsePinLine(await askPin("SUPERGET", isSuper, 2000));
    if (!alive()) return;
  }
  if (got && got.custom !== null) {
    pinSuperCustom.value = got.custom;
    pinState.value = "ok";
    pinMenuNote.value = "";
    return;
  }
  /* 桩回了 AUTH / BUSY：固件是认识这条命令的，只是这一下没办成。 */
  const fwOk = got ? true : pinChangeFwOk(fw.value);
  const silent = silentNote(fwOk);
  pinState.value = fwOk === true ? "silent" : "old";
  pinMenuNote.value = silent.text;
  pinMenuVars.value = silent.vars;
}
function openPinEdit(kind) {
  if (pinState.value !== "ok") return;
  resetPin();
  pinFlow.value = flowNew(kind);
  page.value = "pinedit";
}
function pinPadKey(key) {
  pinAct({ t: "key", key });
}
function pinAct(action) {
  const out = flowStep(pinFlow.value, action);
  pinFlow.value = out.flow;
  if (out.send) pinSubmit(out.send);
}
async function pinSubmit(command) {
  const token = ++pinRun;
  const kind = pinFlow.value.kind;
  const pin = padValue(pinFlow.value.pad);
  const want = kind === "super" ? "superset" : "pinset";
  const mine = (line) => { const got = parsePinLine(line); return got !== null && got.kind === want; };
  const reply = parsePinLine(await askPin(command, mine, 5000));
  if (token !== pinRun || !linkReady.value || page.value !== "pinedit") return;
  if (!reply) {
    pinAct({ t: "timeout", fwOk: pinChangeFwOk(fw.value) });
    return;
  }
  pinAct({ t: "reply", reply });
  if (reply.ok) pinDone(kind, pin);
}
/* 改成了：这条连接不用重新登录。手机上记住的密码按 pin-pad.js 的规则跟着换，然后回到
 * 「修改密码」那一页，新密码从流程里清掉。 */
function pinDone(kind, pin) {
  const have = { saved: savedGate(), session: gatePass.value };
  const next = kind === "super"
    ? rememberAfterSuperset(have, pin, linkItem ? linkItem.name : "", pinSuperCustom.value)
    : rememberAfterPinset(have, pin);
  if (next.saved !== have.saved && pinOk(next.saved)) rememberGate(next.saved);
  gatePass.value = next.session;
  if (kind === "super") pinSuperCustom.value = true;
  gateRemembered.value = /^\d{6}$/.test(savedGate());
  pinMenuNote.value = pinFlow.value.note;
  pinMenuVars.value = null;
  resetPin();
  page.value = "pinmenu";
}
/* 外接键盘（蓝牙键盘、平板的实体键盘）：密码页和改密码页上数字键、退格、回车照样能用。
 * 这两页没有输入框，按键是从 document 上收的，不会因此调出系统键盘。 */
function blurTyping() {
  const el = document.activeElement;
  if (el && typingTarget(el) && typeof el.blur === "function") el.blur();
}
function onPinKeydown(event) {
  if (mod.value === "m01") return;
  if (page.value !== "gate" && page.value !== "pinedit") return;
  if (typingTarget(event.target)) return;
  const key = keyFromEvent(event);
  if (!key) return;
  /* 焦点要是停在键盘的某个按钮上，回车本来会再点它一次：拦掉。 */
  event.preventDefault();
  if (page.value === "gate") {
    if (key === "enter") submitGate();
    else gatePadKey(key);
    return;
  }
  /* 回车只当“确认修改”用；警告框必须用手点，不让回车一路按过去。 */
  if (key === "enter") {
    if (pinFlow.value.stage === "enter") pinAct({ t: "confirm" });
    return;
  }
  pinPadKey(key);
}
document.addEventListener("keydown", onPinKeydown);
/* 手机自动授时（固件 2.6.6 起，规则和命令见 time-sync.js）。连上并通过密码后跑一次：
 * 先读 WiFi、OCPP 两个开关，有一个开着就不发；两个都关着才把手机当前时间和时区发给桩。
 * 旧固件不回 TIMESET，等不到就算了，界面上不提示。 */
let timeWait = null;
let timeSyncRun = 0;
function askTime(command, accept, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (timeWait === finish) timeWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!accept(line)) return;
      clearTimeout(timer);
      timeWait = null;
      resolve(line);
    }
    timeWait = finish;
    send(command);
  });
}
function stopTimeSync() {
  timeSyncRun += 1;
  timeWait = null;
}
function startTimeSync() {
  const token = ++timeSyncRun;
  const alive = () => token === timeSyncRun && linkReady.value && gateState.value === "ok";
  /* 先让连上后那两条查询（SCHEDGET、TELGET）的应答回来，桩的蓝牙回复队列只有 4 格。 */
  setTimeout(async () => {
    if (!alive()) return;
    const result = await runTimeSync({
      ask: askTime,
      now: () => Date.now(),
      tz: () => phoneTzMinutes(),
      alive,
    });
    /* 桩的时区可能跟着手机变了，预约页和首页的钟点都按它算，重新读一次。 */
    if (result === "ok" && alive()) {
      timeFed.value = true;
      send("SCHEDGET");
      /* 桩的时间刚被手机改过：停在时区页上的话，那一行跟着重读。 */
      if (page.value === "tz") readClk();
    }
  }, 400);
}
let menuPull = 0;
const menuGot = { imax: false, sched: false, tel: false, qr: false, ocfw: false, wifi: false, ocpp: false, netstop: false };
/* 一次发出多条查询时，桩上的蓝牙回复队列只有 4 格，后面的回复会被丢掉，
 * 菜单就停在默认的「关」。这里等上一条回来再问下一条。 */
function pullMenu() {
  const token = ++menuPull;
  const steps = ["IMAXGET", "SCHEDGET", "TELGET", "QRGET", "OCFWGET", "WIFISWGET", "OCPPSWGET", "NETSTOPGET"];
  const keys = ["imax", "sched", "tel", "qr", "ocfw", "wifi", "ocpp", "netstop"];
  keys.forEach((key) => { menuGot[key] = false; });
  let index = 0;
  let wait = 0;
  let retried = false;
  const tick = () => {
    if (token !== menuPull || page.value !== "menu") return;
    if (index >= steps.length) {
      /* 菜单上的开关都读完了，再读 4G 开关和模组版本。排在最后：旧固件不回这两条，不拖住前面的。 */
      startLte().then(() => {
        if (token === menuPull && page.value === "menu") startModver(false);
      });
      return;
    }
    if (wait === 0) {
      send(steps[index]);
      wait = 1;
      setTimeout(tick, 120);
      return;
    }
    if (menuGot[keys[index]] || wait >= 8) {
      if (!menuGot[keys[index]] && !retried) {
        retried = true;
        wait = 0;
        setTimeout(tick, 80);
        return;
      }
      index += 1;
      wait = 0;
      retried = false;
      setTimeout(tick, 60);
      return;
    }
    wait += 1;
    setTimeout(tick, 120);
  };
  tick();
}
function openMenu() {
  profiles.value = loadProfiles();
  gateRemembered.value = /^\d{6}$/.test(savedGate());
  page.value = "menu";
  pullMenu();
}
/* ---- 2.8.0 底部标签栏（规则见 tabs.js） ----
 * tab：最近停过的标签首页。二级页按“返回”回到它，所以从预约页进时区设置，返回还是预约页。
 * 切标签只换 page：蓝牙不动，读到的状态和没保存的输入都在。进标签时各读一次自己的数据，
 * 和原来从菜单点进去时发的命令一样。 */
const tab = ref("charge");
watch(page, (now) => {
  if (isTabPage(now)) tab.value = now;
});
/* ---- 设置页的「保存」按钮（状态机见 save-btn.js） ----
 * 保存的结果只写在按钮上：保存中… → 保存成功 / 保存成功，重启生效 / 保存失败：原因，2.5 秒后
 * 变回「保存」；这期间按钮不可点。长的原因写在按钮下面紧挨着的一行小字里（saveWhy），留到
 * 下一次点保存或离开这一页。等不到充电桩应答（看门狗）按「保存失败：充电桩没有应答」。
 * 换页、换一台桩都回到「保存」并清掉定时器。 */
const saveUi = reactive({});
const saveBtns = createSaveBtns({
  onChange: (id, state) => { saveUi[id] = state; },
  onDone: (id, kind) => saveShown(id, kind),
});
function saveSt(id) { return saveUi[id] || SAVE_IDLE; }
function saveLbl(id, idleText, brief) {
  return saveLabel(saveSt(id), idleText == null ? t(SAVE_TEXT.idle) : idleText, t, brief);
}
function saveCls(id) { return saveClass(saveSt(id)); }
function saveOff(id) { return saveLocked(saveSt(id)); }
function saveTone(id) { return saveSt(id).tone; }
function saveWhy(id) {
  const detail = saveSt(id).detail;
  return detail ? t(detail.text, detail.vars || undefined) : "";
}
/* 「保存成功」在按钮上显示完了：本地卡回到卡列表，连热点回到首页（原来是一成功就跳走，
 * 按钮上的结果来不及看）。 */
function saveShown(id, kind) {
  if (kind !== "ok") return;
  if (id === "card" && page.value === "cardedit") {
    cardNote.value = "这是充电桩里保存的本地卡，点一张填写";
    page.value = "cards";
  } else if (id === "wifi" && page.value === "pass") {
    page.value = "charge";
    note.value = "已连接热点";
  }
}
watch(page, () => saveBtns.resetAll());
/* 进密码页、改密码页：别的页上要是还有输入框拿着焦点（系统键盘开着），在这里放掉。 */
watch(page, (now) => { if (now === "gate" || now === "pinmenu" || now === "pinedit") blurTyping(); });
onBeforeUnmount(() => saveBtns.dispose());
onBeforeUnmount(() => { iotListPoll.stop(); unwatchIotShown(); unwatchIotWanted(); iotPressEnd(); dropIotScan(); });
/* 手机键盘弹出时（焦点在文字输入框里）收起标签栏。 */
const typing = ref(false);
function typingTarget(el) {
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  const kind = String(el.type || "text").toLowerCase();
  return kind !== "checkbox" && kind !== "radio" && kind !== "file" && kind !== "button";
}
document.addEventListener("focusin", (event) => { typing.value = typingTarget(event.target); });
document.addEventListener("focusout", () => { typing.value = false; });
const tabBarOn = computed(() => tabBarShown(page.value, linkReady.value, gateState.value === "ok", typing.value));
function scrollTop() {
  try { window.scrollTo(0, 0); } catch (e) {}
}
function goTab(id) {
  if (!isTabPage(id)) return;
  if (page.value === id) {
    scrollTop();
    return;
  }
  if (page.value === "menu") menuPull++;
  if (id === "menu") openMenu();
  else if (id === "sched") openSched();
  else page.value = "charge";
  scrollTop();
}
/* 设置 → 关于 → 管理员密码：只看、只清这台手机上记住的那个，不发命令。 */
const gateRemembered = ref(false);
const authInfoNote = ref("");
function openAuthInfo() {
  menuPull++;
  gateRemembered.value = /^\d{6}$/.test(savedGate());
  authInfoNote.value = "";
  page.value = "authinfo";
}
function clearRememberedGate() {
  forgetGate();
  gateRemembered.value = /^\d{6}$/.test(savedGate());
  authInfoNote.value = "已清除。下次连接这台充电桩要重新输入密码。";
}
/* 隐私协议：扫描页和设置页都能进，返回回到原处。 */
const privacyFrom = ref("scan");
function openPrivacy(from) {
  privacyFrom.value = from === "menu" ? "menu" : "scan";
  if (page.value === "menu") menuPull++;
  page.value = "privacy";
}
/* App 版本（首页底部、设置 → 关于）：先问原生壳（Android PackageInfo / iOS Bundle），老的壳没有
 * appVersion() 时用编译时的 __APP_VERSION__（vite.config.js），都没有显示 "—"。见 app-version.js。
 * 装好以后版本不会变，页面启动时问一次就够。 */
const appVersionInfo = resolveAppVersion(bridge(), typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "");
const appVersionShort = appVersionLabel(appVersionInfo);
const appVersionLong = appVersionFull(appVersionInfo);
/* 扫描页和充电页底部用 (rN)，关于页和更新提示沿用 rN。 */
const revision = h5Rev(typeof __H5_REV__ === "number" ? __H5_REV__ : 0);
const h5RevText = h5RevLabel(revision);
const h5RevTextFooter = h5FooterLabel(revision);
/* 点版本号（扫描页底部、首页底部、设置 → 关于）：手动检查更新——只查界面热更新，不再查安装包（t481u）。
 * 打开 App 后的自动检查在 UpdateDialog.vue 里；规则见 app-update.js。 */
const updRef = ref(null);
function checkAppUpdate() {
  if (updRef.value && updRef.value.check) updRef.value.check();
}
/* 供超跑座舱、极简触控、极客矩阵三套新皮肤渲染完整设置项的结构化数据（与经典设置页一一对应）。 */
const ac06MenuGroups = computed(() => [
  {
    title: "充电设置",
    rows: [
      { id: "imax", title: "最大电流", sub: "方波按这个电流发，充电中立即生效", value: imax.value + " A", run: openImax },
      { id: "plug", title: "即插即充", sub: plugDip.value ? "拨码2 强制打开" : "插枪后自动开始", value: plugDip.value ? t("拨码开") : (plug.value ? t("开") : t("关")), run: () => { page.value = "plug"; } },
      { id: "gbstop", title: "严格模式", sub: "按 GB/T 18487.1-2023 的停止和故障时序", value: gbStopKnown.value ? (gbStopOn.value ? t("开") : t("关")) : "›", run: openGbStop },
      { id: "cards", title: "本地IC卡", sub: "白名单里的卡直接刷卡启动和停止", value: "›", run: openCards },
      { id: "netstop", title: "断网停充", sub: "OCPP 掉线超时后停止充电", value: netStopOn.value ? (t("开") + " " + netStopSec.value + " s") : t("关"), run: openNetStop },
      { id: "orders", title: "充电记录", sub: "最近 10 次，存在充电桩里", value: "›", run: openOrders },
    ],
  },
  {
    title: "网络与平台",
    rows: [
      { id: "wifi", title: "WiFi 配网", sub: "热点", value: wifiOn.value ? t("开") : t("关"), run: openWifi },
      { id: "lte", title: "4G 设置", sub: "移动网络和 APN", value: lteBrief.value, run: openLte },
      { id: "ocpp", title: "OCPP 服务器", sub: "平台地址", value: ocppOn.value ? t("开") : t("关"), run: openOcpp },
      { id: "ocfw", title: "OCPP上报版本号", sub: ocfwText.value || t("跟固件版本相同"), subTranslated: true, value: ocfwOn.value ? t("开") : t("关"), run: openOcfw },
    ],
  },
  {
    title: "保护与屏幕",
    rows: [
      { id: "cfg", title: "保护设置", sub: "过压、欠压、CP、接地、漏电", value: "›", run: openCfg },
      { id: "phase", title: "相位", sub: "单相或三相，决定 L2、L3 是否参与保护判断", value: phaseBrief.value, run: openPhase },
      { id: "tz", title: "时区设置", sub: "屏幕、充电记录和预约的钟点按这个时区", value: tzBrief.value, run: openTz },
      { id: "scrlang", title: "屏幕语言", sub: "充电桩屏幕首页的显示语言", value: scrLangBrief.value, run: openScrLang },
      { id: "scrtheme", title: "屏幕颜色", sub: "充电桩屏幕充电界面的配色", value: scrThemeBrief.value, swatch: scrThemeKnown.value ? screenThemeColor(scrTheme.value) : "", run: openScrTheme },
      { id: "qr", title: "屏幕二维码", sub: "未充电时显示在首页右侧", value: qrOn.value ? t("开") : t("关"), run: openQr },
    ],
  },
  {
    title: "维护",
    rows: [
      { id: "profiles", title: "一键配置", sub: "保存在手机上，可下发到任意一台同型号充电桩", value: profiles.value.length ? String(profiles.value.length) : "›", run: openProfiles },
      { id: "ota", title: "固件升级", sub: "选择本机上的应用固件，校验后发给充电桩", value: fw.value, run: openOta },
      { id: "modver", title: "蓝牙WiFi版本", sub: "蓝牙/WiFi 模组的版本号和固件版本号", value: modverBrief.value, run: openModver },
      { id: "telemetry", title: "遥测", sub: "遥测串口每秒发送状态", value: telemetry.value ? t("开") : t("关"), run: openTelemetry },
      { id: "reboot", title: "重启", sub: "正在充电会先停止，然后复位", value: "›", run: openReboot },
    ],
  },
  {
    title: "关于",
    rows: [
      { id: "skin", title: "界面皮肤", sub: "切换这个 App 的配色与外观风格", value: skinSummaryLabel.value, swatch: activeTheme.value.accent, run: openSkin },
      { id: "rename", title: "设备名称", sub: "只在这台手机上显示，不改充电桩", value: linkShownName.value || "›", run: openRename },
      { id: "authinfo", title: "管理员密码", sub: "连接时核对屏幕上的 6 位密码", value: gateRemembered.value ? t("已记住") : t("未记住"), run: openAuthInfo },
      { id: "pinmenu", title: "修改密码", sub: "修改管理员密码或超级密码", value: "›", run: openPinMenu },
      { id: "privacy", title: "隐私协议", sub: "", value: "›", run: () => openPrivacy("menu") },
      { id: "appver", title: "App 版本", sub: "", value: appVersionLong + " · " + t("热更新") + " " + h5RevText, wide: true, run: checkAppUpdate },
    ],
  },
]);
/* 热更新下载、切换完以后要不要马上重新加载页面，看现在连没连着桩（app-update.js 的 linkState）：
 *   free    在扫描页，没连着：马上重新加载
 *   linked  连着桩：让用户选「立即切换 / 下次生效」
 *   busy    正在发固件、正在读写一键配置（M01 的页面通过 evcM01Busy 报上来）：不允许立即切换
 * UpdateDialog.vue 和 M01App.vue 用 inject 取，所以模板里这两个组件不用多带属性。 */
const m01Busy = ref(false);
provide("evcM01Busy", (on) => { m01Busy.value = !!on; });
function updLinkState() {
  if (mod.value === "m01") return m01Busy.value ? "busy" : "linked";
  if (page.value === "scan" || firstSkinPick.value) return "free";
  if (otaBusy.value || page.value === "profileRun") return "busy";
  return "linked";
}
provide("evcUpdLinkState", updLinkState);
/* 蓝牙/WiFi 模组版本（固件 2.6.12 起，命令和格式见 modver.js）。一次连接读到之后留着，
 * 菜单再打开不重读；没读到（旧固件、模组没回答）时每次打开菜单再试，版本页上可以手动重读。 */
const modverState = ref("idle");      /* idle / asking / ok / unsupported / empty */
const modverItems = ref([]);
let modverRun = 0;
let modverWait = null;
const modverBrief = computed(() => {
  if (modverState.value === "ok") return modverShort(modverItems.value) || t("未知");
  if (modverState.value === "unsupported") return t("固件不支持");
  if (modverState.value === "empty") return t("未知");
  return "…";
});
const modverNote = computed(() => {
  if (modverState.value === "ok") return "";
  if (modverState.value === "unsupported") return "充电桩固件不支持读取模组版本，需要升级到 2.6.12 或更高。";
  if (modverState.value === "empty") return "未知。充电桩还没有从模组读到版本，请稍后重新读取。";
  return "正在读取";
});
function askModver(command, accept, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (modverWait === finish) modverWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!accept(line)) return;
      clearTimeout(timer);
      modverWait = null;
      resolve(line);
    }
    modverWait = finish;
    send(command);
  });
}
function resetModver() {
  modverRun += 1;
  modverWait = null;
  modverState.value = "idle";
  modverItems.value = [];
}
async function startModver(force) {
  if (modverState.value === "asking") return;
  if (modverState.value === "ok" && !force) return;
  const token = ++modverRun;
  const alive = () => token === modverRun && linkReady.value &&
    (page.value === "menu" || page.value === "modver");
  if (modverState.value !== "ok") modverItems.value = [];
  modverState.value = "asking";
  const result = await readModver({
    ask: askModver,
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    alive,
    fw: fw.value === "—" ? "" : fw.value,
  });
  if (token !== modverRun) return;
  if (result.state === "ok") {
    modverItems.value = result.items;
    modverState.value = "ok";
  } else if (result.state === "gone") {
    modverState.value = modverItems.value.length ? "ok" : "idle";
  } else {
    modverItems.value = [];
    modverState.value = result.state;
  }
}
/* 4G（固件 2.6.16 起，命令、互斥规则和旧固件的退路见 lte.js）。开关、APN、状态都是问一条等
 * 一条；开关改完后把 WiFi、遥测、OCPP、4G 四个开关重读一遍，各页显示的以读回来的为准。 */
const lteState = ref("idle");         /* idle / asking / ok / unsupported / silent */
const lteOn = ref(false);
const lteHold = ref(0);
const lteBusy = ref(false);           /* 开关或 APN 正在保存 */
const lteNote = ref("");
const lteApn = reactive({ proto: "0", apn: "", user: "", pass: "" });
const lteApnDirty = ref(false);
const lteStat = ref(null);            /* 最近一次 LTESTAT */
const lteCell = ref(null);            /* 最近一次 LTECELL（频段、RSRQ、SINR、小区、IMSI） */
const ltePassShow = ref(false);
const lteHome = ref(null);            /* 最近一行是 LTEB 时的 { state, dbm, oper }；又来 WCFG 就清掉 */
let lteRun = 0;
let lteWait = null;
const lteReady = computed(() => lteState.value === "ok");
/* 这台桩可能有 4G：读到过开关，或者版本够新还没来得及读。旧固件上 WiFi 页、遥测页不多出提示。 */
const lteMaybe = computed(() => lteState.value === "ok" ||
  (lteState.value !== "unsupported" && lteSupported(fw.value === "—" ? "" : fw.value) === true));
const lteBrief = computed(() => {
  if (lteState.value === "ok") return lteOn.value ? t("开") : t("关");
  if (lteState.value === "unsupported") return t("固件不支持");
  if (lteState.value === "silent") return t("未知");
  return "…";
});
const lteHomeLine = computed(() => (lteHome.value
  ? lteHomeText(t(lteStateLabel(lteHome.value.state)), lteHome.value.state, lteHome.value.dbm)
  : ""));
const lteRows = computed(() => {
  const s = lteStat.value;
  const text = (value) => (value ? value : "--");
  if (!s) {
    return ["联网状态", "信号强度", "运营商", "网络制式", "频段", "注册状态", "小区信息", "SIM 卡状态", "IP 地址",
      "ICCID", "IMSI", "IMEI", "模块型号", "模块固件版本"].map((key) => ({ key, value: "…" }));
  }
  /* 4G 关着、或者不在 LTE 下时没有小区这几项。 */
  const c = s.on ? lteCell.value : null;
  const regName = lteRegLabel(s.reg);
  const simName = lteSimLabel(s.sim);
  return [
    { key: "联网状态", value: t(lteStateLabel(s.state)) },
    { key: "信号强度", value: lteSignalText(s.dbm, s.rsrp, c ? c.rsrq : null, c ? c.sinr : null) },
    { key: "运营商", value: text(s.oper) },
    { key: "网络制式", value: text(s.rat) },
    { key: "频段", value: text(c ? c.band : "") },
    { key: "注册状态", value: s.reg === null ? "--" : (regName ? s.reg + " · " + t(regName) : String(s.reg)) },
    { key: "小区信息", value: lteCellText(c) },
    { key: "SIM 卡状态", value: simName ? t(simName) : text(s.sim) },
    { key: "IP 地址", value: text(s.ip) },
    { key: "ICCID", value: text(s.iccid) },
    { key: "IMSI", value: text(c ? c.imsi : "") },
    { key: "IMEI", value: text(s.imei) },
    { key: "模块型号", value: text(s.model) },
    { key: "模块固件版本", value: text(s.fw) },
  ];
});
function askLte(command, accept, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (lteWait === finish) lteWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!accept(line)) return;
      clearTimeout(timer);
      lteWait = null;
      resolve(line);
    }
    lteWait = finish;
    send(command);
  });
}
function lteIo(token, pages) {
  return {
    ask: askLte,
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    alive: () => token === lteRun && linkReady.value && (!pages || pages.indexOf(page.value) >= 0),
    fw: fw.value === "—" ? "" : fw.value,
  };
}
function resetLte() {
  lteRun += 1;
  lteWait = null;
  lteState.value = "idle";
  lteOn.value = false;
  lteHold.value = 0;
  lteBusy.value = false;
  lteNote.value = "";
  lteApn.proto = "0";
  lteApn.apn = "";
  lteApn.user = "";
  lteApn.pass = "";
  lteApnDirty.value = false;
  lteStat.value = null;
  lteCell.value = null;
  ltePassShow.value = false;
  lteHome.value = null;
}
function applyLteRead(result) {
  if (result.state === "gone") {
    if (lteState.value === "asking") lteState.value = "idle";
    return false;
  }
  lteState.value = result.state;
  if (result.state === "ok" && Date.now() >= lteHold.value) lteOn.value = result.on;
  return result.state === "ok";
}
/* 菜单上那一行：每次打开菜单读一次开关。旧固件（版本读得出）一条都不发。 */
async function startLte() {
  const token = ++lteRun;
  if (lteState.value !== "ok") lteState.value = "asking";
  const result = await readLte(lteIo(token, ["menu"]));
  if (token !== lteRun) return;
  applyLteRead(result);
}
function fillApn(got) {
  lteApn.proto = String(got.proto);
  lteApn.apn = got.apn;
  lteApn.user = got.user;
  lteApn.pass = got.pass;
  lteApnDirty.value = false;
}
/* 4G 页：读开关 → 读 APN → 每 3 秒读一次状态，离开页面为止。skipRead：开关刚读过。 */
async function startLtePage(skipRead) {
  const token = ++lteRun;
  const io = lteIo(token, ["lte"]);
  if (skipRead !== true) {
    if (lteState.value !== "ok") lteState.value = "asking";
    const result = await readLte(io);
    if (token !== lteRun) return;
    if (!applyLteRead(result)) return;
    if (!lteApnDirty.value) {
      const got = await readApn(io);
      if (token !== lteRun) return;
      if (got && !lteApnDirty.value) fillApn(got);
    }
  }
  await pollLteStat(io, (stat) => {
    lteStat.value = stat;
    if (!stat.on) lteCell.value = null;
  }, (cell) => { lteCell.value = cell; });
}
function openLte() {
  menuPull++;
  lteNote.value = "";
  lteApnDirty.value = false;
  lteStat.value = null;
  lteCell.value = null;
  ltePassShow.value = false;
  page.value = "lte";
  startLtePage();
}
/* 四个开关重读一遍。pages：只在这些页面上读（不传就不管在哪一页）。 */
async function lteResync(token, pages) {
  const got = await rereadSwitches(lteIo(token, pages));
  if (token !== lteRun) return;
  if (got.lte !== null) {
    lteState.value = "ok";
    lteOn.value = got.lte;
  }
}
/* WiFi 页、遥测页把开关打开之后：桩可能顺带关了 4G，重读一遍。旧固件不做这一步。 */
function lteAfterOther() {
  if (!lteMaybe.value) return;
  lteResync(++lteRun, null);
}
async function setLteOn(on) {
  if (!lteReady.value || lteBusy.value) return;
  const token = ++lteRun;
  const io = lteIo(token, ["lte"]);
  const next = lteExclusive({ wifi: wifiOn.value, lte: lteOn.value, tel: telemetry.value, ocpp: ocppOn.value }, "lte", on);
  lteOn.value = next.lte;
  wifiOn.value = next.wifi;
  telemetry.value = next.tel;
  ocppOn.value = next.ocpp;
  lteHold.value = Date.now() + 2500;
  lteBusy.value = true;
  lteNote.value = on ? "正在打开 4G" : "正在关闭 4G";
  const result = await sendLteSet(io, lteSetCommand(on));
  if (token !== lteRun) {
    lteBusy.value = false;
    return;
  }
  lteHold.value = 0;
  wifiSwHold.value = 0;
  ocppSwHold.value = 0;
  telemetryHold.value = 0;
  if (result !== "gone") await lteResync(token, ["lte"]);
  lteBusy.value = false;
  if (token !== lteRun || result === "gone") return;
  if (result === "ok") lteNote.value = on ? "4G 已打开，WiFi 和遥测已关闭。断电后仍然有效" : "4G 已关闭";
  else if (result === "fail") lteNote.value = "4G 开关没有保存";
  else lteNote.value = "充电桩没有应答，没有保存";
  startLtePage(true);
}
async function saveApn() {
  if (!lteReady.value || lteBusy.value) return;
  const cfg = { proto: lteApn.proto, apn: lteApn.apn, user: lteApn.user, pass: lteApn.pass };
  /* 发命令、读回各有自己的超时（lte.js）；看门狗只是兜底。 */
  if (!saveBtns.begin("apn", 20000)) return;
  if (apnError(cfg)) {
    saveBtns.fail("apn", "APN 设置不对", "没有保存。APN 名称、账号、密码最长 32 个可见英文字符，不能有空格和双引号");
    return;
  }
  const token = ++lteRun;
  const io = lteIo(token, ["lte"]);
  lteBusy.value = true;
  const result = await sendLteSet(io, apnCommand(cfg));
  if (token !== lteRun) {
    lteBusy.value = false;
    saveBtns.reset("apn");
    return;
  }
  if (result === "ok") {
    /* 读回来确认，输入框以桩里存的为准。 */
    const got = await readApn(io);
    if (token !== lteRun) {
      lteBusy.value = false;
      saveBtns.reset("apn");
      return;
    }
    if (got) fillApn(got);
  }
  lteBusy.value = false;
  if (result === "gone") {
    saveBtns.reset("apn");
    return;
  }
  /* 4G 模块自己重新启动，不用重启充电桩：按钮上是「保存成功」，下面一行说明。 */
  if (result === "ok") saveBtns.ok("apn", "已保存。4G 模块会重新启动，用新的设置联网");
  else if (result === "fail") saveBtns.fail("apn", "充电桩不接受", "没有保存。充电桩不接受这组 APN 设置");
  else saveBtns.silent("apn");
  startLtePage(true);
}
/* 时区设置（命令、旧固件的退路见 tz.js）。点一格就存：TZSET，再 TZGET 读回来确认；
 * 桩里的时区、菜单上的字、高亮都以读回来的为准。 */
const tzSaving = ref(false);
const tzPick = ref(null);
let tzRun = 0;
let tzWait = null;
const tzBrief = computed(() => (tzKnown.value ? tzLabel(tzMin.value) : "…"));
const tzListed = computed(() => tzIndex(tzMin.value) >= 0);
const tzLegacy = computed(() => tzSupported(fw.value === "—" ? "" : fw.value) === false);
/* 2.6.8 起离线模式（WiFi、OCPP 都关）下手机的心跳带着手机的时区，桩跟着改。 */
const tzFollowsPhone = computed(() => heartbeatTimed.value && !wifiOn.value && !ocppOn.value);
function askTz(command, accept, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (tzWait === finish) tzWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!accept(line)) return;
      clearTimeout(timer);
      tzWait = null;
      resolve(line);
    }
    tzWait = finish;
    send(command);
  });
}
function resetTz() {
  tzRun += 1;
  tzWait = null;
  tzSaving.value = false;
  tzPick.value = null;
  saveBtns.reset("tz");
}
/* 时区页顶上的“充电桩当前时间”（命令、旧固件的退路见 charger-clock.js）。进页面读一次
 * TIMEGET，之后每秒按手机走过的时间往前推，字只在跨分时变；隔一阵再读一次校准。时区用
 * tzMin：点选的时区读回确认后这一行马上按新时区重算，再读一次 TIMEGET。 */
const clkBase = ref(null);        /* 最近一次读到的 { unix, at } */
const clkNoTime = ref(false);     /* 最近一次读到的是“桩还没有时间” */
const clkNow = ref(Date.now());
const timeFed = ref(false);       /* 这次连接里桩收下过手机的授时（ACK TIMESET OK） */
let clkRun = 0;
let clkWait = null;
let clkTimer = 0;
let clkReadAt = 0;
const clkOld = computed(() => timeGetSupported(fw.value === "—" ? "" : fw.value) === false);
const clkShown = computed(() => chargerClock({
  base: clkBase.value,
  noTime: clkNoTime.value,
  phoneFed: timeFed.value || (tzFollowsPhone.value && clockReady.value),
  tz: tzMin.value,
  tzKnown: tzKnown.value,
  nowMs: clkNow.value,
}));
function askClk(command, accept, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (clkWait === finish) clkWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!accept(line)) return;
      clearTimeout(timer);
      clkWait = null;
      resolve(line);
    }
    clkWait = finish;
    send(command);
  });
}
async function readClk() {
  const token = ++clkRun;
  clkWait = null;
  clkReadAt = Date.now();
  const result = await readChargerTime({
    ask: askClk,
    alive: () => token === clkRun && linkReady.value && page.value === "tz",
    fw: fw.value === "—" ? "" : fw.value,
  });
  if (token !== clkRun || result.state === "gone") return;
  clkNow.value = Date.now();
  clkBase.value = result.state === "ok" ? result.base : null;
  clkNoTime.value = result.state === "notime";
  if (Number.isInteger(result.tz) && !tzSaving.value) {
    tzMin.value = result.tz;
    tzKnown.value = true;
  }
}
function stopClk() {
  clkRun += 1;
  clkWait = null;
  if (clkTimer) clearInterval(clkTimer);
  clkTimer = 0;
}
function resetClk() {
  stopClk();
  clkBase.value = null;
  clkNoTime.value = false;
  timeFed.value = false;
}
function startClk() {
  stopClk();
  clkNow.value = Date.now();
  readClk();
  clkTimer = setInterval(() => {
    if (page.value !== "tz") {
      stopClk();
      return;
    }
    clkNow.value = Date.now();
    /* 存时区的那几条命令在路上时不插进去；固件升级排着数据时也不问。 */
    if (tzSaving.value || otaBusy.value || !linkReady.value || typeof clkWait === "function") return;
    if (clkNow.value - clkReadAt >= (clkBase.value ? CLOCK_RESYNC_MS : CLOCK_RETRY_MS)) readClk();
  }, 1000);
}
function openTz() {
  menuPull++;
  resetTz();
  page.value = "tz";
  send("SCHEDGET");
  startClk();
}
async function pickZone(zone) {
  if (tzSaving.value || saveOff("tz")) return;
  if (tzKnown.value && zone === tzMin.value) {
    saveBtns.reset("tz");
    return;
  }
  /* 点的那一格就是保存按钮：结果写在那一格上。saveZone 自己有超时，看门狗只是兜底。 */
  if (!saveBtns.begin("tz", 20000)) return;
  const token = ++tzRun;
  const alive = () => token === tzRun && linkReady.value && page.value === "tz";
  tzSaving.value = true;
  tzPick.value = zone;
  const result = await saveZone({
    ask: askTz,
    alive,
    fw: fw.value === "—" ? "" : fw.value,
    tz: zone,
  });
  if (token !== tzRun) return;
  tzSaving.value = false;
  if (result.state === "gone") {
    saveBtns.reset("tz");
    return;
  }
  if (Number.isInteger(result.tz)) {
    tzMin.value = result.tz;
    tzKnown.value = true;
  }
  if (result.state === "ok") saveBtns.ok("tz");
  else if (result.state === "time") saveBtns.fail("tz", "还没有时间", "没有保存。充电桩里有预约但还没有时间，请先关闭预约或等时间校对后再改。");
  else if (result.state === "silent") saveBtns.silent("tz");
  else saveBtns.fail("tz");
  /* 预约页、充电记录的钟点都按桩的时区：整行再读一次。 */
  if (linkReady.value) send("SCHEDGET");
  /* 顶上的时间已经按读回来的时区重算了；再从桩读一次。 */
  clkNow.value = Date.now();
  if (linkReady.value && page.value === "tz") readClk();
}
/* 屏幕语言（命令见 scrlang.js）。进页面读一次 SCRLANGGET；点一种就存：SCRLANGSET，再
 * SCRLANGGET 读回来确认。界面上的高亮、菜单上的字都以读回来的为准。 */
const scrLang = ref(0);
const scrLangKnown = ref(false);
const scrLangState = ref("idle");       /* idle / reading / ok / silent */
const scrLangSaving = ref(false);
const scrLangPick = ref(null);
const scrLangNote = ref("");
let scrLangRun = 0;
let scrWait = null;
const scrLangBrief = computed(() => (scrLangKnown.value ? screenLangName(scrLang.value) : "›"));
function askScr(command, accept, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (scrWait === finish) scrWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!accept(line)) return;
      clearTimeout(timer);
      scrWait = null;
      resolve(line);
    }
    scrWait = finish;
    send(command);
  });
}
function resetScrLang() {
  scrLangRun += 1;
  scrWait = null;
  scrLangSaving.value = false;
  scrLangPick.value = null;
  scrLangNote.value = "";
}
async function openScrLang() {
  menuPull++;
  resetScrLang();
  page.value = "scrlang";
  const token = scrLangRun;
  const alive = () => token === scrLangRun && linkReady.value && page.value === "scrlang";
  scrLangState.value = "reading";
  scrLangNote.value = "正在读取";
  const result = await readScreenLang({ ask: askScr, alive });
  if (token !== scrLangRun || result.state === "gone") return;
  if (result.state === "ok") {
    scrLang.value = result.lang;
    scrLangKnown.value = true;
    scrLangState.value = "ok";
    scrLangNote.value = "";
  }
  else {
    scrLangState.value = "silent";
    scrLangNote.value = "充电桩没有应答。充电桩固件可能还不支持屏幕语言，需要升级后再设置";
  }
}
async function pickScrLang(id) {
  if (scrLangSaving.value || scrLangState.value !== "ok" || saveOff("scrlang")) return;
  if (scrLangKnown.value && id === scrLang.value) {
    saveBtns.reset("scrlang");
    return;
  }
  if (!saveBtns.begin("scrlang", 20000)) return;
  const token = ++scrLangRun;
  const alive = () => token === scrLangRun && linkReady.value && page.value === "scrlang";
  scrLangSaving.value = true;
  scrLangPick.value = id;
  scrLangNote.value = "";
  const result = await saveScreenLang({ ask: askScr, alive, lang: id });
  if (token !== scrLangRun) return;
  scrLangSaving.value = false;
  if (result.state === "gone") {
    saveBtns.reset("scrlang");
    return;
  }
  if (Number.isInteger(result.lang)) {
    scrLang.value = result.lang;
    scrLangKnown.value = true;
  }
  if (result.state === "ok") saveBtns.ok("scrlang");
  else if (result.state === "silent") saveBtns.silent("scrlang");
  else saveBtns.fail("scrlang");
}
/* 屏幕颜色（命令见 scrtheme.js）。和屏幕语言同一种做法：进页面读一次 SCRTHEMEGET；点一种
 * 就存：SCRTHEMESET，再 SCRTHEMEGET 读回来确认。等应答用的是屏幕语言那一个 scrWait
 * （两页不会同时开着）。 */
const scrTheme = ref(SCREEN_THEME_DEFAULT);
const scrThemeKnown = ref(false);
const scrThemeState = ref("idle");      /* idle / reading / ok / silent */
const scrThemeSaving = ref(false);
const scrThemePick = ref(null);
const scrThemeNote = ref("");
let scrThemeRun = 0;
const scrThemeBrief = computed(() => (scrThemeKnown.value ? t(screenThemeName(scrTheme.value)) : "›"));
function resetScrTheme() {
  scrThemeRun += 1;
  scrWait = null;
  scrThemeSaving.value = false;
  scrThemePick.value = null;
  scrThemeNote.value = "";
}
async function openScrTheme() {
  menuPull++;
  resetScrTheme();
  page.value = "scrtheme";
  const token = scrThemeRun;
  const alive = () => token === scrThemeRun && linkReady.value && page.value === "scrtheme";
  scrThemeState.value = "reading";
  scrThemeNote.value = "正在读取";
  const result = await readScreenTheme({ ask: askScr, alive });
  if (token !== scrThemeRun || result.state === "gone") return;
  if (result.state === "ok") {
    scrTheme.value = result.theme;
    scrThemeKnown.value = true;
    scrThemeState.value = "ok";
    scrThemeNote.value = "";
  }
  else {
    scrThemeState.value = "silent";
    scrThemeNote.value = "充电桩没有应答。充电桩固件可能还不支持屏幕颜色，需要升级后再设置";
  }
}
async function pickScrTheme(id) {
  if (scrThemeSaving.value || scrThemeState.value !== "ok" || saveOff("scrtheme")) return;
  if (scrThemeKnown.value && id === scrTheme.value) {
    saveBtns.reset("scrtheme");
    return;
  }
  if (!saveBtns.begin("scrtheme", 20000)) return;
  const token = ++scrThemeRun;
  const alive = () => token === scrThemeRun && linkReady.value && page.value === "scrtheme";
  scrThemeSaving.value = true;
  scrThemePick.value = id;
  scrThemeNote.value = "";
  const result = await saveScreenTheme({ ask: askScr, alive, theme: id });
  if (token !== scrThemeRun) return;
  scrThemeSaving.value = false;
  if (result.state === "gone") {
    saveBtns.reset("scrtheme");
    return;
  }
  if (Number.isInteger(result.theme)) {
    scrTheme.value = result.theme;
    scrThemeKnown.value = true;
  }
  if (result.state === "ok") saveBtns.ok("scrtheme");
  else if (result.state === "silent") saveBtns.silent("scrtheme");
  else saveBtns.fail("scrtheme");
}
/* 严格模式（原名新国标 6 秒停充；命令和规矩见 gbstop.js）。
 * 设置页和相位同一种做法：进页面读一次 GBSTOPGET；点开关就存：GBSTOPSET，再 GBSTOPGET 读回来
 * 确认，等应答用屏幕语言那一个 scrWait。桩每秒的 LIVE 行里也带着这个设置，菜单上的字跟着它走。
 * 首页的停止按钮：设置开着、正在充电时点了停止，按钮置灰并倒计时 6.5 秒（按钮上从 7 数到 1），这期间再点不发；
 * 桩报继电器已经断开（LIVE 行里“正在等车”回到 0）就提前放开。设置关着时和以前一样。 */
const gbStopOn = ref(false);
const gbStopKnown = ref(false);
const gbStopState = ref("idle");        /* idle / reading / ok / silent */
const gbStopSaving = ref(false);
const gbStopNote = ref("");
let gbStopRun = 0;
const stopGuard = newStopGuard();
const stopNow = ref(Date.now());
const stopVer = ref(0);
let chargeToken = "";
const stopBtn = computed(() => (stopVer.value, stopView(stopGuard, stopNow.value)));
function stopRefresh(now) {
  stopNow.value = now;
  stopVer.value += 1;
}
/* 倒计时每 250 ms 走一下；没有在等的时候什么都不做。 */
setInterval(() => {
  if (stopGuard.until) {
    const now = Date.now();
    if (!stopView(stopGuard, now).disabled) resetStopGuard(stopGuard);
    stopRefresh(now);
  }
}, 250);
/* 启动和停止之间至少隔 1 秒（charge-toggle-guard.js）：点了启动 1 秒内「停止」置灰、点了不算，
 * 反过来一样。从点下去的那一刻算；桩回“启动未被接受”就马上放开。断开时清掉。 */
const toggleGuard = newToggleGuard();
const toggleVer = ref(0);
let toggleTimer = 0;
const toggleOff = computed(() => {
  const now = (toggleVer.value, Date.now());
  return { start: toggleBlocked(toggleGuard, "START", now), stop: toggleBlocked(toggleGuard, "STOP", now) };
});
/* 重新算一次按钮的样子；还有按钮在等，就在它放开的那一刻再来一次。 */
function toggleRefresh() {
  clearTimeout(toggleTimer);
  toggleTimer = 0;
  toggleVer.value += 1;
  const left = toggleNextMs(toggleGuard, Date.now());
  if (left > 0) toggleTimer = setTimeout(toggleRefresh, Math.min(left, TOGGLE_GAP_MS) + 15);
}
function resetToggle() {
  resetToggleGuard(toggleGuard);
  toggleRefresh();
}
onBeforeUnmount(() => clearTimeout(toggleTimer));
function tapStart() {
  if (!bridge()) return;
  if (!toggleTap(toggleGuard, "START", Date.now())) return;
  toggleRefresh();
  send("START");
}
function tapStop() {
  const now = Date.now();
  if (!bridge() || toggleBlocked(toggleGuard, "STOP", now)) return;
  if (!stopTap(stopGuard, now, { gbOn: gbStopOn.value, charging: gbChargingState(chargeToken) })) return;
  stopRefresh(now);
  send("STOP");
  toggleTap(toggleGuard, "STOP", now);
  toggleRefresh();
}
function resetGbStop() {
  gbStopRun += 1;
  if (typeof scrWait === "function") scrWait = null;
  gbStopSaving.value = false;
  gbStopNote.value = "";
}
async function openGbStop() {
  if (!linkReady.value) return;
  resetGbStop();
  page.value = "gbstop";
  const token = gbStopRun;
  const alive = () => token === gbStopRun && linkReady.value && page.value === "gbstop";
  gbStopState.value = "reading";
  gbStopNote.value = "正在读取";
  const result = await readGbStop({ ask: askScr, alive });
  if (token !== gbStopRun || result.state === "gone") return;
  if (result.state === "ok") {
    gbStopOn.value = result.on;
    gbStopKnown.value = true;
    gbStopState.value = "ok";
    gbStopNote.value = "";
  }
  else {
    gbStopState.value = "silent";
    gbStopNote.value = "充电桩没有应答。充电桩固件可能还不支持这个设置，需要升级后再设置";
  }
}
async function setGbStop(on) {
  if (gbStopSaving.value || gbStopState.value !== "ok") return;
  const token = ++gbStopRun;
  const alive = () => token === gbStopRun && linkReady.value && page.value === "gbstop";
  const before = gbStopOn.value;
  gbStopSaving.value = true;
  gbStopOn.value = !!on;
  gbStopNote.value = "正在保存";
  const result = await saveGbStop({ ask: askScr, alive, on: !!on });
  if (token !== gbStopRun) return;
  gbStopSaving.value = false;
  if (result.state === "gone") {
    gbStopOn.value = before;
    gbStopNote.value = "";
    return;
  }
  gbStopOn.value = typeof result.on === "boolean" ? result.on : before;
  if (result.state === "ok") gbStopNote.value = "已保存，断电后仍然有效";
  else if (result.state === "silent") gbStopNote.value = "充电桩没有应答，没有保存";
  else gbStopNote.value = "没有保存";
}

/* 相位（命令见 phase.js）。和屏幕语言同一种做法：进页面读一次 PHASEGET；点一种就存：
 * PHASESET，再 PHASEGET 读回来确认。等应答也用屏幕语言那一个 scrWait（几页不会同时开着）。 */
const phaseNow = ref(0);
const phaseKnown = ref(false);
const phaseState = ref("idle");         /* idle / reading / ok / silent */
const phaseSaving = ref(false);
const phaseNote = ref("");
const phasePick = ref(null);          /* 刚点的那一格：保存的结果写在它上面 */
let phaseRun = 0;
const phaseBrief = computed(() => (phaseKnown.value ? t(phaseName(phaseNow.value)) : "›"));
function resetPhase() {
  phaseRun += 1;
  scrWait = null;
  phaseSaving.value = false;
  phaseNote.value = "";
}
async function openPhase() {
  menuPull++;
  resetPhase();
  page.value = "phase";
  const token = phaseRun;
  const alive = () => token === phaseRun && linkReady.value && page.value === "phase";
  phaseState.value = "reading";
  phaseNote.value = "正在读取";
  const result = await readPhase({ ask: askScr, alive });
  if (token !== phaseRun || result.state === "gone") return;
  if (result.state === "ok") {
    phaseNow.value = result.phase;
    phaseKnown.value = true;
    phaseState.value = "ok";
    phaseNote.value = "";
  }
  else {
    phaseState.value = "silent";
    phaseNote.value = "充电桩没有应答。充电桩固件可能太旧，需要升级后再设置";
  }
}
async function pickPhase(id) {
  if (phaseSaving.value || phaseState.value !== "ok" || saveOff("phase")) return;
  if (phaseKnown.value && id === phaseNow.value) {
    saveBtns.reset("phase");
    return;
  }
  if (!saveBtns.begin("phase", 20000)) return;
  const token = ++phaseRun;
  const alive = () => token === phaseRun && linkReady.value && page.value === "phase";
  phaseSaving.value = true;
  phasePick.value = id;
  phaseNote.value = "";
  const result = await savePhase({ ask: askScr, alive, phase: id });
  if (token !== phaseRun) return;
  phaseSaving.value = false;
  if (result.state === "gone") {
    saveBtns.reset("phase");
    return;
  }
  if (Number.isInteger(result.phase)) {
    phaseNow.value = result.phase;
    phaseKnown.value = true;
  }
  if (result.state === "ok") saveBtns.ok("phase");
  else if (result.state === "busy") saveBtns.fail("phase", "正在充电", "充电桩正在充电，不能改相位。请先停止充电再改");
  else if (result.state === "silent") saveBtns.silent("phase");
  else saveBtns.fail("phase");
}
function openModver() {
  menuPull++;
  page.value = "modver";
  if (modverState.value !== "ok") startModver(false);
}
const PROFILE_KEY = "ac06-oneclick";
function loadProfiles() {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    /* 没有 format 的旧记录（2.8.0 之前的 App 存的）照样列出来。 */
    return raw.filter(storedProfileOk);
  } catch (e) {
    return [];
  }
}
function storeProfiles(list) {
  profiles.value = list;
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(list)); } catch (e) {}
}
function profileWhen(ms) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "";
  const p = (n) => (n < 10 ? "0" : "") + n;
  return date.getFullYear() + "-" + p(date.getMonth() + 1) + "-" + p(date.getDate()) +
    " " + p(date.getHours()) + ":" + p(date.getMinutes());
}
function defaultProfileName() {
  const date = new Date();
  const p = (n) => (n < 10 ? "0" : "") + n;
  return "配置 " + p(date.getMonth() + 1) + "-" + p(date.getDate()) + " " +
    p(date.getHours()) + ":" + p(date.getMinutes());
}
function newProfileId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function openProfiles() {
  profiles.value = loadProfiles();
  profileAskId.value = "";
  profileDeleteId.value = "";
  exportAsk.value = false;
  profileFileNote.value = "";
  profileFileVars.value = null;
  page.value = "profiles";
}
/* 导出：先在页面上警告文件里有明文密码，确认后交给手机系统的保存窗口
 * （安卓 ACTION_CREATE_DOCUMENT，iOS 文件 App 的导出），结果由原生用 {t:"export"} 告诉页面。 */
function askExport() {
  profileAskId.value = "";
  profileDeleteId.value = "";
  profileFileNote.value = "";
  profileFileVars.value = null;
  exportAsk.value = profiles.value.length > 0;
}
function confirmExport() {
  exportAsk.value = false;
  profileFileVars.value = null;
  const now = Date.now();
  const text = exportText(loadProfiles(), now);
  const name = exportFileName(now);
  const api = bridge();
  if (api && typeof api.exportFile === "function") {
    profileFileNote.value = "正在打开保存窗口";
    try {
      api.exportFile(name, text);
    } catch (e) {
      profileFileNote.value = "导出失败";
    }
    return;
  }
  if (!api) {
    /* 不在手机 App 里（电脑浏览器调试）：浏览器自己下载。 */
    try {
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      profileFileNote.value = "已导出。文件里有明文密码，请妥善保管";
    } catch (e) {
      profileFileNote.value = "导出失败";
    }
    return;
  }
  profileFileNote.value = "这个版本的手机 App 不能导出文件，请更新 App";
}
function exportDone(msg) {
  profileFileVars.value = null;
  if (msg && msg.ok) profileFileNote.value = "已导出。文件里有明文密码，请妥善保管";
  else if (msg && msg.s === "cancel") profileFileNote.value = "已取消导出";
  else profileFileNote.value = "导出失败";
}
/* 导入：用和固件升级一样的 <input type="file">。整份文件都合格才加进列表，已有的不动。 */
function pickImport() {
  exportAsk.value = false;
  profileAskId.value = "";
  profileDeleteId.value = "";
  profileFileNote.value = "";
  profileFileVars.value = null;
  if (importInput.value) importInput.value.click();
}
function onImportFile(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  profileFileVars.value = null;
  if (file.size > IMPORT_MAX_BYTES) {
    profileFileNote.value = "文件太大，不是一键配置文件";
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const got = importText(String(reader.result || ""), loadProfiles(), newProfileId);
    if (got.error) {
      profileFileVars.value = got.vars || null;
      profileFileNote.value = got.error;
      return;
    }
    if (got.list.length) storeProfiles(got.list.concat(loadProfiles()));
    profileFileVars.value = { n: got.list.length, same: got.same };
    if (!got.list.length) profileFileNote.value = "文件里的配置都已经在列表里，没有重复导入";
    else if (got.same) profileFileNote.value = "导入了 {n} 份配置，另有 {same} 份已经在列表里";
    else profileFileNote.value = "导入了 {n} 份配置";
  };
  reader.onerror = () => {
    profileFileNote.value = "读不了这个文件";
  };
  reader.readAsText(file);
}
function beginSaveProfile() {
  profileNaming.value = "save";
  profileEditId.value = "";
  profileNameInput.value = defaultProfileName();
  profileNameNote.value = "这个名称只存在手机上。读完后会出现在一键配置列表里。";
  page.value = "profileName";
}
function beginRename(item) {
  profileNaming.value = "rename";
  profileEditId.value = item.id;
  profileNameInput.value = item.name;
  profileNameNote.value = "改的是手机上的名称，不连充电桩";
  page.value = "profileName";
}
function askApply(item) {
  profileDeleteId.value = "";
  exportAsk.value = false;
  profileFileNote.value = "";
  profileWithLte.value = defaultWithLte(item.body);
  profileAskId.value = item.id;
}
function askDelete(item) {
  profileAskId.value = "";
  exportAsk.value = false;
  profileFileNote.value = "";
  profileDeleteId.value = item.id;
}
function removeProfile(item) {
  storeProfiles(loadProfiles().filter((row) => row.id !== item.id));
  profileDeleteId.value = "";
}
function commitProfileName() {
  const name = cleanProfileName(profileNameInput.value);
  if (!name) {
    profileNameNote.value = "请填写名称，最长 32 个字";
    return;
  }
  if (profileNaming.value === "rename") {
    const list = loadProfiles();
    const item = list.find((row) => row.id === profileEditId.value);
    if (item) item.name = name;
    storeProfiles(list);
    page.value = "profiles";
    return;
  }
  runProfileJob("read", blankBody(), name, {});
}
function startApply(item) {
  if (!storedProfileOk(item)) return;
  const opts = { withLte: !!profileWithLte.value && hasSection("lte", item.body) };
  profileAskId.value = "";
  profileWithLte.value = false;
  runProfileJob("write", JSON.parse(JSON.stringify(item.body)), item.name, opts);
}
function profileLogText(row) {
  const vars = Object.assign({}, row.vars || {});
  if (vars.name) vars.name = t(vars.name);
  if (vars.reason) vars.reason = t(vars.reason);
  return t(row.text, vars);
}
async function pushProfileLog(text, kind, vars) {
  profileLog.value.push({ text, kind, vars: vars || null });
  await nextTick();
  const box = profileLogBox.value;
  if (box) box.scrollTop = box.scrollHeight;
}
/* 桩在 AT 模式下一次只发一行，前面排着状态行时（最多 3 行，每行等模组回 OK，
 * 上限 0.8 秒）一条应答最慢要 2.4 秒左右，所以一次等 3 秒，没等到再问一遍。
 * 下发后的读回可能赶上桩正在连刚保存的热点，那段时间它不发蓝牙，多等几遍。 */
const PROFILE_ASK_MS = 3000;
async function askLine(run, command, accept, tries) {
  let line = null;
  for (let attempt = 0; attempt < (tries || 2); attempt++) {
    if (run !== profileRunId || page.value !== "profileRun") return null;
    line = await roundTrip(command, accept, PROFILE_ASK_MS);
    if (line || run !== profileRunId || page.value !== "profileRun") return line;
  }
  return line;
}
/* 下发完一项，马上把这一项读回来，和手机上存的那份比。 */
async function verifySection(run, key, body) {
  const plan = readPlan(key);
  const got = blankBody();
  if (!plan.list) return "这份配置里没有这一项";
  for (let i = 0; i < plan.list.length; i++) {
    const step = plan.list[i];
    const line = await askLine(run, step.command, step.accept, 5);
    if (run !== profileRunId || page.value !== "profileRun") return null;
    if (!line) return "写入后读回核对超时";
    if (!step.ok(line, got)) return "回复内容不能用";
  }
  return sameSection(key, body, got) ? "" : "读回的值和写入的不一样";
}
/* opts.withLte：下发确认里勾了「同时下发 4G 开关」。 */
async function runProfileJob(mode, body, name, opts) {
  const run = ++profileRunId;
  profileMode.value = mode;
  profileTitle.value = name;
  profileLog.value = [];
  profileDone.value = 0;
  profileTotal.value = SECTIONS.length;
  profilePercent.value = 0;
  profileFinished.value = false;
  profileDoneNote.value = "";
  page.value = "profileRun";
  let failed = 0;
  for (let i = 0; i < SECTIONS.length; i++) {
    if (run !== profileRunId || page.value !== "profileRun") return;
    const section = SECTIONS[i];
    /* 桩的固件不认识这一项（4G 是 2.6.16 起、屏幕语言和颜色是 2.8.0 起才有的），这份备份里
     * 没有它（旧 App 存的），或者用户没勾（4G 开关）：跳过，不算失败。不然旧固件的桩永远存
     * 不了备份，旧备份也永远下发不完。 */
    const skip = sectionSkip(section, mode, fw.value === "—" ? "" : fw.value, body, opts);
    if (skip) {
      await pushProfileLog("{name}已跳过：{reason}", "run", { name: section.name, reason: skip });
      if (run !== profileRunId || page.value !== "profileRun") return;
      profileDone.value = i + 1;
      profilePercent.value = Math.round(profileDone.value * 100 / SECTIONS.length);
      continue;
    }
    const plan = mode === "read" ? readPlan(section.key)
      : writePlan(section.key, body, Object.assign({ cardSlots: cardSlots.value }, opts || {}));
    await pushProfileLog(mode === "read" ? "正在读取{name}" : "正在设置{name}", "run", { name: section.name });
    if (run !== profileRunId || page.value !== "profileRun") return;
    profilePercent.value = Math.round(i * 100 / SECTIONS.length);
    if (!plan.list) {
      failed += 1;
      await pushProfileLog("{name}设置失败：{reason}", "bad", { name: section.name, reason: plan.error || "这份配置里没有这一项" });
      profileDone.value = i + 1;
      profilePercent.value = Math.round(profileDone.value * 100 / SECTIONS.length);
      continue;
    }
    let sectionOk = true;
    let reason = "回复超时";
    let quiet = "";
    for (let stepIndex = 0; stepIndex < plan.list.length; stepIndex++) {
      if (run !== profileRunId || page.value !== "profileRun") return;
      const step = plan.list[stepIndex];
      profilePercent.value = Math.round((i + stepIndex / plan.list.length) * 100 / SECTIONS.length);
      const line = await askLine(run, step.command, step.accept);
      if (run !== profileRunId || page.value !== "profileRun") return;
      /* 屏幕语言、颜色：版本号够了但桩一声不吭（2.8.0 开发版的固件），按不支持跳过。 */
      quiet = quietSkip(section, line);
      if (quiet) break;
      if (!line || !step.ok(line, body)) {
        sectionOk = false;
        reason = step.reason(line);
        break;
      }
    }
    if (quiet) {
      await pushProfileLog("{name}已跳过：{reason}", "run", { name: section.name, reason: quiet });
      if (run !== profileRunId || page.value !== "profileRun") return;
      profileDone.value = i + 1;
      profilePercent.value = Math.round(profileDone.value * 100 / SECTIONS.length);
      continue;
    }
    if (sectionOk && mode === "write") {
      const bad = await verifySection(run, section.key, body);
      if (run !== profileRunId || page.value !== "profileRun") return;
      if (bad) {
        sectionOk = false;
        reason = bad;
      }
    }
    if (sectionOk) {
      await pushProfileLog(mode === "read" ? "{name}读取成功" : "{name}设置成功", "ok", { name: section.name });
    } else {
      failed += 1;
      await pushProfileLog(mode === "read" ? "{name}读取失败：{reason}" : "{name}设置失败：{reason}", "bad", {
        name: section.name,
        reason,
      });
    }
    profileDone.value = i + 1;
    profilePercent.value = Math.round(profileDone.value * 100 / SECTIONS.length);
  }
  if (run !== profileRunId || page.value !== "profileRun") return;
  profileFinished.value = true;
  if (mode === "read") {
    if (failed) {
      profileDoneNote.value = "有项目没有读到，没有保存";
      return;
    }
    const list = loadProfiles();
    list.unshift(makeProfile(name, body, Date.now(), newProfileId()));
    storeProfiles(list);
    profileDoneNote.value = "已保存到一键配置";
    return;
  }
  profileDoneNote.value = failed ? "有项目没有写上" : "下发完成";
}
function openCards() {
  page.value = "cards";
  cardNote.value = "正在读取本地卡";
  send("CARDGET");
}
function openCard(index) {
  cardIndex.value = index;
  cardInput.value = cards.value[index] || "";
  cardNote.value = "最长 10 位，留空再保存就是删除这张卡";
  page.value = "cardedit";
}
function saveCard() {
  const text = String(cardInput.value || "");
  if (!saveBtns.begin("card")) return;
  if (text.length > 10 || /[^\x21-\x7E]/.test(text)) {
    saveBtns.fail("card", "卡号不对", "没有保存。卡号最长 10 位，只能是可见英文字符");
    return;
  }
  send("CARDSET\t" + (cardIndex.value + 1) + "\t" + text);
}
function openQr() {
  page.value = "qr";
  qrNote.value = "正在读取充电桩里的设置";
  send("QRGET");
}
function openOcfw() {
  page.value = "ocfw";
  ocfwNote.value = "正在读取充电桩里的设置";
  send("OCFWGET");
}
function saveOcfw() {
  const text = String(ocfwText.value || "");
  if (!saveBtns.begin("ocfw")) return;
  if (text.length > 20 || (text.length > 0 && /[^\x21-\x7E]/.test(text))) {
    saveBtns.fail("ocfw", "版本号不对", "没有保存。版本号最长 20 位，只能是可见英文字符");
    return;
  }
  send("OCFWSET\t" + (ocfwOn.value ? "1" : "0") + "\t" + text);
}
function saveQr() {
  const text = String(qrText.value || "");
  if (!saveBtns.begin("qr")) return;
  if (text.length > 47 || /[^\x20-\x7E]/.test(text)) {
    saveBtns.fail("qr", "内容不对", "没有保存。内容最长 47 个英文字符");
    return;
  }
  send("QRSET\t" + (qrOn.value ? "1" : "0") + "\t" + text);
}
function openTelemetry() {
  page.value = "telemetry";
  telemetryNote.value = "正在读取充电桩里的开关";
  send("TELGET");
}
function setTelemetry(on) {
  /* 4G 开着时打开遥测：桩会把 4G 关掉（WiFi 也关着的话 OCPP 一起关）。 */
  if (on && lteOn.value) {
    const next = lteExclusive({ wifi: wifiOn.value, lte: true, tel: telemetry.value, ocpp: ocppOn.value }, "tel", true);
    lteOn.value = next.lte;
    ocppOn.value = next.ocpp;
    lteClosedBy = "tel";
  }
  telemetry.value = on;
  telemetryHold.value = Date.now() + 2500;
  telemetryNote.value = on ? "正在打开遥测" : "正在关闭遥测";
  send("TELSET\t" + (on ? "1" : "0"));
}
function openOrders() {
  orders.value = [];
  page.value = "orders";
  send("SCHEDGET");
  send("ORDGET");
}
function pad2(n) {
  return (n < 10 ? "0" : "") + n;
}
function fmtUnix(unix) {
  if (!unix) return "时间未同步";
  const local = new Date(unix * 1000 + tzMin.value * 60000);
  return local.getUTCFullYear() + "-" + pad2(local.getUTCMonth() + 1) + "-" +
    pad2(local.getUTCDate()) + " " + pad2(local.getUTCHours()) + ":" +
    pad2(local.getUTCMinutes());
}
function orderStop(token) {
  if (!token || token === "NONE") return "未记录";
  return orderFaults[token] || stops[token] || token;
}
function orderStart(token) {
  return starts[token] || "未知";
}
function orderUser(token) {
  if (!token) return "";
  const kept = String(token).replace(/[^A-Za-z0-9]/g, "");
  return kept.slice(-8);
}
function fmtDur(sec) {
  if (sec == null || sec < 0 || sec >= 0xffffffff) return "未记录";
  let left = sec;
  const hour = Math.floor(left / 3600);
  left = left % 3600;
  const minute = Math.floor(left / 60);
  left = left % 60;
  return pad2(hour) + ":" + pad2(minute) + ":" + pad2(left);
}
function openSched() {
  page.value = "sched";
  schedNote.value = clockReady.value
    ? "时间已校对。预约钟点按充电桩的时区计算，保存后下次打开还能看到。"
    : "充电桩还没有时间，不能预约。";
  send("SCHEDGET");
}
/* 预约页不再改时区（2.6.14 起在“时区设置”里改）。SCHEDSET 这条命令仍然带时区，
 * 带的是刚从桩里读到的那个，所以保存预约不会动它。 */
function saveSched() {
  const tz = tzMin.value;
  const hour = parseInt(String(schedHour.value).trim(), 10);
  const minute = parseInt(String(schedMinute.value).trim(), 10);
  if (!saveBtns.begin("sched")) return;
  if (!tzKnown.value) {
    saveBtns.fail("sched", "还没读到时区", "还没有读到充电桩的时区，请稍后再试");
    send("SCHEDGET");
    return;
  }
  if (!Number.isFinite(hour) || hour < 0 || hour > 23 ||
      !Number.isFinite(minute) || minute < 0 || minute > 59) {
    saveBtns.fail("sched", "时间不对", "时间用 0 到 23 时、0 到 59 分");
    return;
  }
  if (schedMode.value !== 0 && !clockReady.value) {
    saveBtns.fail("sched", "还没有时间", "还没有服务器时间，请等 OCPP 心跳校对后再预约");
    return;
  }
  send("SCHEDSET\t" + tz + "\t" + schedMode.value + "\t" + hour + "\t" + minute);
}
function openImax() {
  imaxInput.value = imax.value;
  imaxNote.value = "6 到 32 安，默认 32。充电中修改后，方波马上按新电流发。断电后仍然有效。";
  page.value = "imax";
  send("IMAXGET");
}
function saveImax() {
  const amp = parseInt(String(imaxInput.value).trim(), 10);
  if (!saveBtns.begin("imax")) return;
  if (!Number.isFinite(amp) || amp < 6 || amp > 32) {
    saveBtns.fail("imax", "电流范围不对", "请填 6 到 32 的整数");
    return;
  }
  send("IMAXSET\t" + amp);
}
function resetCharge() {
  stateText.value = "正在连接";
  faultText.value = "";
  ocppText.value = "OCPP 未连接";
  ocppKind.value = "off";
  duration.value = "--:--:--";
  power.value = "—";
  energy.value = "0.000 kWh";
  fw.value = "—";
  cardWide.value = false;
  earthLive.value = "—";
  cpLive.value = "—";
  clock.value = "时间未同步";
  volts.value = ["—", "—", "—"];
  amps.value = ["—", "—", "—"];
  wifi.value = "WiFi —";
  wifiLinkNow = "";
  wifiSsidNow = "";
  wifiRssiNow = null;
  wifiRssiPending = false;
  resetModver();
  resetLte();
  resetTz();
  resetClk();
  tzKnown.value = false;
  schedSaved.known = false;
  schedDirty.value = false;
  resetScrLang();
  scrLangKnown.value = false;
  scrLangState.value = "idle";
  resetScrTheme();
  scrThemeKnown.value = false;
  scrThemeState.value = "idle";
  resetPin();
  pinState.value = "idle";
  pinSuperCustom.value = false;
  pinMenuNote.value = "";
  resetPhase();
  phaseKnown.value = false;
  phaseState.value = "idle";
  resetGbStop();
  gbStopKnown.value = false;
  gbStopOn.value = false;
  gbStopState.value = "idle";
  resetStopGuard(stopGuard);
  chargeToken = "";
  resetToggle();
  stopRefresh(Date.now());
  wifiSaved.value = "未配置热点";
  resetWip();
  resetOcppMode();
  plug.value = false;
  plugDip.value = false;
  plugHold.value = 0;
  telemetry.value = false;
  telemetryNote.value = "";
  telemetryHold.value = 0;
  wifiOn.value = false;
  ocppOn.value = false;
  wifiSwHold.value = 0;
  ocppSwHold.value = 0;
  wifiClosedOcpp = false;
  lteClosedBy = "";
  netStopOn.value = false;
  netStopSec.value = "60";
  netStopNote.value = "";
  netStopHold.value = 0;
  rebootAsk.value = false;
  rebootNote.value = "";
}

function openWifi() {
  page.value = "wifi";
  aps.value = [];
  wifiNote.value = "这是充电桩里保存的热点。要换热点再点搜索";
  send("WIFISWGET");
  send("WCFGGET");
  readWip();
}
/* ---- WiFi 的 IP 设置（3.05，规则和命令在 wifi-ip.js）----
 * 进 WiFi 页读一次 WIPGET；3.04 及更早的固件不回，这一块只写固件不支持。选 DHCP / 手动，
 * 手动时填四个地址，点保存：App 先校验，不对就在按钮上写原因、不发；对了发 WIPSET，再
 * WIPGET 读回来核对。等应答用屏幕语言那一个 scrWait（几页不会同时开着）。 */
const wipState = ref("idle");           /* idle / reading / ok / silent */
const wipForm = reactive(blankWifiIp());
const wipBad = ref("");                 /* 填错的那一格 */
let wipRun = 0;
function fillWip(cfg) {
  Object.assign(wipForm, blankWifiIp(), cfg || {});
  wipBad.value = "";
}
function resetWip() {
  wipRun += 1;
  wipState.value = "idle";
  fillWip(null);
}
async function readWip() {
  const token = ++wipRun;
  const alive = () => token === wipRun && linkReady.value && page.value === "wifi";
  wipState.value = "reading";
  const result = await readWifiIp({ ask: askScr, alive });
  if (token !== wipRun || result.state === "gone") return;
  if (result.state === "ok") {
    fillWip(result.cfg);
    wipState.value = "ok";
  } else {
    wipState.value = "silent";
  }
}
function setWipMode(mode) {
  wipForm.mode = mode === "static" ? "static" : "dhcp";
  wipBad.value = "";
}
async function saveWip() {
  if (wipState.value !== "ok" || !saveBtns.begin("wip", 12000)) return;
  const token = ++wipRun;
  const alive = () => token === wipRun && linkReady.value && page.value === "wifi";
  const result = await saveWifiIp({ ask: askScr, alive, cfg: { ...wipForm } });
  if (token !== wipRun) return;
  if (result.state === "gone") { saveBtns.reset("wip"); return; }
  if (result.state === "invalid") {
    wipBad.value = result.field;
    saveBtns.fail("wip", "填错了", result.why);
    return;
  }
  if (result.state === "ok") {
    fillWip(result.cfg);
    saveBtns.ok("wip", "已保存，断电后仍然有效");
    return;
  }
  if (result.cfg) fillWip(result.cfg);
  if (result.state === "silent") saveBtns.fail("wip", SAVE_SILENT, "充电桩没有应答，没有保存");
  else saveBtns.fail("wip", "充电桩不接受", "充电桩没有收下这组设置，原来的设置没有改");
}
function scanWifi() {
  aps.value = [];
  wifiNote.value = "正在搜索热点";
  send("WSCAN");
}
function setWifiOn(on) {
  wifiClosedOcpp = !on && ocppOn.value;
  /* 4G 开着时打开 WiFi：桩会把 4G 关掉。 */
  if (on && lteOn.value) {
    lteOn.value = false;
    lteClosedBy = "wifi";
  }
  wifiOn.value = on;
  if (wifiClosedOcpp) ocppOn.value = false;
  wifiSwHold.value = Date.now() + 2500;
  wifiNote.value = on ? "正在打开 WiFi" : "正在关闭 WiFi";
  send("WIFISWSET\t" + (on ? "1" : "0"));
}
function pickAp(ap) {
  picked.value = ap.ssid;
  password.value = "";
  wifiNote.value = "输入密码后连接";
  page.value = "pass";
}
function stopWifiJoin(message) {
  wifiJoining.value = false;
  if (wifiJoinTimer) {
    clearTimeout(wifiJoinTimer);
    wifiJoinTimer = 0;
  }
  if (!message) {
    /* 取消、换页、换桩：还在「保存中…」的按钮回到原样。 */
    if (saveSt("wifi").kind === "busy") saveBtns.reset("wifi");
    return;
  }
  /* 没连上：写在「连接并保存」按钮上，完整的一句在按钮下面；不在这一页时还是写到提示里。 */
  const why = WIFI_JOIN_WHY[message] || "";
  if (!saveBtns.fail("wifi", why, why ? message : null)) wifiNote.value = message;
}
const WIFI_JOIN_WHY = {
  "连接超时，可以再输入密码并连接": "连接超时",
  "没有连上，可以再输入密码并连接": "没有连上",
  "正在搜索或连接，请稍等": "充电桩正忙",
};
function joinWifi() {
  if (wifiJoining.value) return;
  /* 连热点最长等 25 秒（下面的定时器），看门狗放在它后面兜底。 */
  if (!saveBtns.begin("wifi", 30000)) return;
  const ssid = picked.value;
  const pass = password.value;
  const ssidBytes = new TextEncoder().encode(ssid).length;
  const passBytes = new TextEncoder().encode(pass).length;
  if (!ssidBytes || ssidBytes > 32 || passBytes > 32 || /[\t\n]/.test(ssid + pass)) {
    saveBtns.fail("wifi", "名称或密码不对", "名称或密码不能用，最长 32 字节");
    return;
  }
  wifiJoinWanted = ssid;
  wifiJoining.value = true;
  wifiJoinStart = Date.now();
  if (wifiJoinTimer) clearTimeout(wifiJoinTimer);
  wifiJoinTimer = setTimeout(() => {
    wifiJoinTimer = 0;
    if (!wifiJoining.value) return;
    stopWifiJoin("连接超时，可以再输入密码并连接");
  }, 25000);
  send("WJOIN\t" + ssid + "\t" + pass);
}
function openOcpp() {
  page.value = "ocpp";
  ocppUrl.value = "";
  ocppNote.value = "正在读取充电桩里的地址";
  ocppModeNote.value = "";
  send("OCPPSWGET");
  send("OCPPGET");
  readOcppModeNow();
}
/* ---- OCPP 默认系统 / 自定义平台（3.05，ocpp-mode.js）----
 * 进 OCPP 页读一次 OCPPMODEGET（问两次没回就是老固件，页面照旧只有地址框）。点「默认系统」/
 * 「自定义平台」马上 OCPPMODESET，再读回核对。开关和模式各管各的：拨开关只发 OCPPSWSET。
 * 等应答用屏幕语言那一个 scrWait（几页不会同时开着）。 */
const ocppModeState = ref("idle");      /* idle / reading / ok / silent */
const ocppMode = ref("");
const ocppModeBusy = ref(false);
const basicBusy = ref(false);
const ocppModeNote = ref("");
let ocppModeRun = 0;
const ocppView = computed(() => ocppPageView(ocppModeState.value, ocppMode.value));
/* 默认系统时不说“还没有地址”（地址不用填）。 */
const ocppNoteShown = computed(() => {
  if (ocppView.value.showUrl) return ocppNote.value;
  return /地址/.test(ocppNote.value) ? "" : ocppNote.value;
});
function resetOcppMode() {
  ocppModeRun += 1;
  ocppModeState.value = "idle";
  ocppMode.value = "";
  ocppModeBusy.value = false;
  ocppModeNote.value = "";
}
async function readOcppModeNow() {
  const token = ++ocppModeRun;
  const alive = () => token === ocppModeRun && linkReady.value && page.value === "ocpp";
  ocppModeState.value = "reading";
  const result = await readOcppMode({ ask: askScr, alive });
  if (token !== ocppModeRun || result.state === "gone") return;
  if (result.state === "ok") {
    ocppMode.value = result.mode;
    ocppModeState.value = "ok";
  } else {
    ocppModeState.value = "silent";
  }
}
async function pickOcppMode(mode) {
  if (ocppModeBusy.value || ocppModeState.value !== "ok") return;
  if (mode === ocppMode.value) return;
  const token = ++ocppModeRun;
  const alive = () => token === ocppModeRun && linkReady.value && page.value === "ocpp";
  ocppModeBusy.value = true;
  ocppModeNote.value = "正在保存";
  const result = await saveOcppMode({ ask: askScr, alive, mode });
  if (token !== ocppModeRun) return;
  ocppModeBusy.value = false;
  if (result.state === "gone") { ocppModeNote.value = ""; return; }
  if (result.state === "ok") {
    ocppMode.value = result.mode;
    if (result.mode === OCPP_MODE_CUSTOM) {
      ocppModeNote.value = "已切换到自定义平台。断电后仍然有效";
      ocppNote.value = "正在读取充电桩里的地址";
      send("OCPPGET");          /* 存着的自定义地址还在，读回来填进框里 */
    }
    else {
      ocppModeNote.value = "已切换到默认系统。断电后仍然有效";
    }
    return;
  }
  if (result.mode) ocppMode.value = result.mode;
  ocppModeNote.value = result.state === "silent" ? "充电桩没有应答，没有保存" : "充电桩没有收下这组设置，原来的设置没有改";
}
function openNetStop() {
  page.value = "netstop";
  netStopNote.value = "正在读取充电桩里的设置";
  send("NETSTOPGET");
}
function saveNetStop() {
  const sec = parseInt(String(netStopSec.value).trim(), 10);
  if (!saveBtns.begin("netstop")) return;
  if (!Number.isFinite(sec) || sec < 10 || sec > 600) {
    saveBtns.fail("netstop", "时长不对", "没有保存。时长只能是 10 到 600 秒");
    return;
  }
  netStopHold.value = Date.now() + 2500;
  send("NETSTOPSET\t" + (netStopOn.value ? "1" : "0") + "\t" + sec);
}
function openReboot() {
  rebootAsk.value = false;
  rebootNote.value = "";
  page.value = "reboot";
}
function confirmReboot() {
  rebootAsk.value = false;
  rebootNote.value = "充电桩正在重启";
  send("REBOOT");
}
function setOcppOn(on) {
  ocppOn.value = on;
  ocppSwHold.value = Date.now() + 2500;
  ocppNote.value = on ? "正在打开 OCPP" : "正在关闭 OCPP";
  send("OCPPSWSET\t" + (on ? "1" : "0"));      /* 只改开关：模式和地址不动（ocpp-mode.js 的 ocppSwitchCommand） */
}
function saveOcpp() {
  const url = ocppUrl.value.trim();
  if (!saveBtns.begin("ocpp")) return;
  if (!ocppUrlOk(url)) {
    saveBtns.fail("ocpp", "地址不对", "地址需要是 ws(s)://主机/路径，最长 127 字节");
    return;
  }
  /* 默认系统时地址框是藏着的，到不了这里；ocppSaveCommands 在默认系统时什么都不发（不把地址存成自定义）。 */
  if (!ocppSaveCommands({ mode: ocppModeState.value === "ok" ? ocppMode.value : OCPP_MODE_CUSTOM, url }).length) {
    saveBtns.reset("ocpp");
    return;
  }
  send("OCPPSET\t" + url);
}
function openCfg() {
  page.value = "cfg";
  cfgNote.value = "正在读取保护设置";
  send("CFGGET");
}
function saveCfg() {
  const nums = [cfg.over, cfg.under, cfg.ab, cfg.bc, cfg.cd, cfg.ef].map((v) => Number(String(v).trim()));
  const earthMin = Number(String(cfg.earthMin).trim());
  if (!saveBtns.begin("cfg")) return;
  if (nums.some((n) => !Number.isFinite(n)) || !Number.isFinite(earthMin)) {
    saveBtns.fail("cfg", "请填数字", "请把过压、欠压、接地阈值和四条 CP 分界都填成数字");
    return;
  }
  if (earthMin < 50 || earthMin > 250) {
    saveBtns.fail("cfg", "接地阈值不对", "没有保存。接地故障阈值只能是 50 到 250 V");
    return;
  }
  const limitError = voltageLimitError(cfg.over, cfg.under);
  if (limitError) {
    saveBtns.fail("cfg", "电压范围不对", limitError);
    return;
  }
  send("CFGSET\t" + nums.map((n, i) => (i < 2 ? n.toFixed(0) : n.toFixed(2))).join("\t") + "\t" + (cfg.earth ? "1" : "0") + "\t" + (cfg.leak ? "1" : "0") + "\t" + earthMin.toFixed(0));
}
function setPlug(on) {
  plug.value = on;
  plugHold.value = Date.now() + 2500;
  note.value = on ? "正在打开即插即充" : "正在关闭即插即充";
  send("PLUGSET\t" + (on ? "1" : "0"));
}

const states = {
  SELFCHECK: "自检", AVAILABLE: "待机", STANDBY: "待机", CONNECTED: "已插枪",
  PLUGGED: "已插枪", PREPARING: "车辆暂停", SUSPENDED_EV: "车辆暂停",
  // 电网或电表短时异常，桩暂停输出，稳定后自动接着充。固件 2.5.6 之后的可靠性修复新增。
  SUSPENDED_EVSE: "电网异常，等待恢复",
  RELAY_PULL_IN: "继电器吸合", CHARGING: "充电中", FINISHED: "已停止",
  STOPPED: "已停止", BLOCKED: "故障",
};
const stops = {
  USER: "用户停止", SAFETY: "故障停止", CP_FAULT: "导引故障",
  VENTILATION_REQUIRED: "需要通风", DISCONNECTED: "枪已拔出", RELAY_REJECTED: "继电器异常",
  CARD: "刷卡停止", BLE: "蓝牙停止", REMOTE: "远程停止", SCREEN: "屏幕停止", DEBUG: "调试口停止",
  POWER: "掉电停止", OFFLINE: "断网停止",
};
const orderFaults = {
  ESTOP: "急停停止", LEAK: "漏电停止", EARTH: "接地停止", SENSOR: "漏保传感器停止",
  SELFTEST: "漏保自检停止", OVERTEMP: "枪温过高停止", NTC: "温度传感器停止", METER: "计量故障停止",
  RELAY: "接触器无法闭合", WELDED: "接触器粘连", OV: "过压停止", UV: "欠压停止", OC: "过流停止",
  SHORT: "短路停止", PHASE: "缺相停止", POWER: "掉电停止",
};
const starts = {
  PLUG: "插枪即充", PRIV: "特权卡", WHITE: "白名单卡", CARD: "平台刷卡",
  APP: "APP远程", BLE: "蓝牙", SCHED: "预约到点", DEBUG: "调试口",
};
const faults = {
  ESTOP: "急停按下", LEAK: "漏电故障", EARTH: "接地故障", SENSOR: "漏保传感器故障",
  SELFTEST: "漏保自检失败", OVERTEMP: "枪温过高", NTC: "温度传感器故障", METER: "计量故障",
  RELAY: "接触器无法闭合", WELDED: "接触器粘连", OV: "过压", UV: "欠压", OC: "过流",
  SHORT: "短路", PHASE: "缺相",
};

function faultLabel(token) {
  if (!token || token === "NONE") return "";
  const names = token.split("+").map((name) => faults[name]).filter(Boolean);
  return names.join("、");
}
const wifiLinks = {
  UP: "WiFi 已连接",
  JOINING: "WiFi 连接中",
  FAIL: "WiFi 连接失败",
  DOWN: "WiFi 未连接",
};
function saneSsid(ssid) {
  if (ssid === "-") return "";
  if (!ssid || ssid.length > 32 || /[\u0000-\u001F\u007F\uFFFD]/.test(ssid)) return null;
  return ssid;
}
function clockText(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(value || "");
  if (!m) return "时间未同步";
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  const local = new Date(utc + tzMin.value * 60000);
  const p = (n) => (n < 10 ? "0" : "") + n;
  return local.getUTCFullYear() + "-" + p(local.getUTCMonth() + 1) + "-" +
    p(local.getUTCDate()) + " " + p(local.getUTCHours()) + ":" +
    p(local.getUTCMinutes()) + ":" + p(local.getUTCSeconds());
}
function pad(n) {
  return (n < 10 ? "0" : "") + n;
}
function energyText(raw) {
  const wh = Math.max(0, parseInt(raw, 10) || 0);
  return (wh / 1000).toFixed(3) + " kWh";
}
function powerText(token) {
  if (!token || token === "PWN" || token === "PW") return "—";
  const watts = parseFloat(token.slice(2));
  if (!Number.isFinite(watts)) return "—";
  return (watts / 1000).toFixed(2) + " kW";
}
function durationText(raw) {
  const seconds = Math.max(0, parseInt(raw, 10) || 0);
  return pad(Math.floor(seconds / 3600)) + ":" + pad(Math.floor(seconds / 60) % 60) + ":" + pad(seconds % 60);
}
function ocppLabel(token) {
  if (token === "ON") return { text: "OCPP 已连接", kind: "on" };
  if (token === "BUSY") return { text: "OCPP 正在连接", kind: "busy" };
  return { text: "OCPP 未连接", kind: "off" };
}
/* 首页「WiFi 已连接」那一行。信号强度来自 LIVE 行（固件 2.6.5 起），只在已连接时显示；
 * 旧固件没有这个字段，这一行和以前一样。 */
let wifiLinkNow = "";
let wifiSsidNow = "";
let wifiRssiNow = null;
/* 桩的 LIVE 行有信号强度这个字段、但还没有数值：已连接时显示 (--)，和屏幕一样。 */
let wifiRssiPending = false;
function showWifiStatus() {
  const label = wifiLinks[wifiLinkNow];
  if (label) wifi.value = wifiStatusText(label, wifiLinkNow, wifiSsidNow, wifiRssiNow, wifiRssiPending);
}
function applyWifiConfig(link, ssid) {
  const saved = saneSsid(ssid);
  if (saved === null) return;
  wifiSaved.value = saved || "未配置热点";
  if (wifiLinks[link]) {
    wifiLinkNow = link;
    wifiSsidNow = saved;
    showWifiStatus();
  }
  if (wifiJoinWanted && saved === wifiJoinWanted && link === "UP" && Date.now() - wifiJoinStart >= 800) {
    wifiJoinWanted = "";
    /* 「保存成功」先在按钮上显示完，再回首页（saveShown）。不是从这个按钮连的（没在保存中）
     * 就照旧马上回首页。 */
    const shown = saveBtns.ok("wifi");
    stopWifiJoin("");
    if (!shown) {
      page.value = "charge";
      note.value = "已连接热点";
    }
    return;
  }
  if (wifiJoining.value && saved === picked.value && link === "FAIL") {
    stopWifiJoin("没有连上，可以再输入密码并连接");
  }
}
function statSavedSsid(part) {
  for (let i = 0; i < part.length; i++) {
    const tok = part[i];
    if (!(tok === "PWN" || tok === "PW" || /^PW-?\d+(?:\.\d+)?$/.test(tok))) continue;
    const clockTok = part[i + 1] || "";
    if (clockTok !== "-" && !/^\d{4}-\d{2}-\d{2}T/.test(clockTok)) continue;
    return part.slice(i + 2).join(" ").trim();
  }
  return null;
}

function applyStat(line) {
  const part = line.split(" ");
  if (part.length < 10) return;
  const faultFirst = !/^\d+$/.test(part[2]);
  const base = faultFirst ? 3 : 2;
  let faultToken = faultFirst ? part[2] : "NONE";
  if (states[part[1]]) stateText.value = states[part[1]];
  /* 严格模式：状态已经不是充电中了（停下来了、出故障了），停止按钮不用再等。 */
  chargeToken = part[1];
  stopState(stopGuard, gbChargingState(chargeToken), Date.now());
  stopRefresh(Date.now());
  duration.value = durationText(part[base]);
  power.value = "—";
  for (let i = 0; i < part.length; i++) {
    if (part[i].indexOf("PW") === 0) {
      power.value = powerText(part[i]);
      break;
    }
  }
  volts.value = [part[base + 1], part[base + 2], part[base + 3]];
  amps.value = [part[base + 4], part[base + 5], part[base + 6]];
  const stopAt = base + 7;
  const wifiAt = base + 8;
  let plugAt = base + 9;
  if (part.length > wifiAt + 1 &&
      (part[wifiAt + 1] === "OFF" || part[wifiAt + 1] === "BUSY" || part[wifiAt + 1] === "ON")) {
    const link = ocppLabel(part[wifiAt + 1]);
    ocppText.value = link.text;
    ocppKind.value = link.kind;
    plugAt = wifiAt + 2;
  }
  let clockAt = plugAt;
  let foundClock = false;
  let iso = "";
  const bit = (s) => s === "0" || s === "1";
  const versionToken = (s) => /^\d+\.\d+/.test(s || "") && s.indexOf("-") < 0 && s.indexOf("T") < 0;
  if (part.length > plugAt && bit(part[plugAt])) {
    let saved = part[plugAt] === "1";
    let dip = false;
    clockAt = plugAt + 1;
    if (part.length > plugAt + 2 && bit(part[plugAt + 1]) && bit(part[plugAt + 2])) {
      saved = part[plugAt + 1] === "1";
      dip = part[plugAt + 2] === "1";
      clockAt = plugAt + 3;
      if (/^\d+$/.test(part[clockAt] || "")) {
        energy.value = energyText(part[clockAt]);
        clockAt += 1;
      }
      if (versionToken(part[clockAt])) {
        fw.value = part[clockAt];
        clockAt += 1;
      }
      followZone();
    }
    plugDip.value = dip;
    if (Date.now() >= plugHold.value) plug.value = saved;
    if (!faultFirst && part.length > clockAt && part[clockAt].indexOf("T") < 0 && part[clockAt] !== "-") {
      faultToken = part[clockAt];
      clockAt += 1;
    }
    if (part.length > clockAt && part[clockAt].indexOf("T") > 0) {
      iso = part[clockAt];
      foundClock = true;
    } else if (part.length > clockAt && part[clockAt] === "-") {
      foundClock = true;
    }
  }
  if (!iso) {
    for (let i = 0; i < part.length; i++) {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(part[i])) {
        iso = part[i];
        if (!foundClock) {
          clockAt = i;
          foundClock = true;
        }
        break;
      }
    }
  }
  if (iso) clock.value = clockText(iso);
  else if (foundClock) clock.value = "时间未同步";
  faultText.value = faultLabel(faultToken);
  const savedSsid = statSavedSsid(part);
  if (savedSsid !== null) applyWifiConfig(part[wifiAt], savedSsid === "" ? "-" : savedSsid);
  if (faultToken !== "NONE") {
    if (faultText.value) note.value = faultText.value;
  } else if (part.length > stopAt && stops[part[stopAt]]) note.value = stops[part[stopAt]];
  else if (page.value !== "plug" && note.value !== "已保存，正在连接" && note.value.indexOf("即插即充") !== 0 && note.value.indexOf("已记住") !== 0) note.value = "状态已更新";
}

function applyAck(line) {
  if (line.indexOf("SCHEDSET") >= 0 && line.indexOf("TIME") >= 0) {
    clockReady.value = false;
    saveBtns.fail("sched", "还没有时间", "还没有服务器时间，不能预约");
    return;
  }
  if (line.indexOf("SCHEDSET") >= 0 && line.indexOf("OK") >= 0) {
    schedDirty.value = false;
    saveBtns.ok("sched");
    send("SCHEDGET");
    return;
  }
  if (line.indexOf("SCHEDSET") >= 0) {
    saveBtns.fail("sched");
    return;
  }
  if (line.indexOf("IMAXSET") >= 0 && line.indexOf("OK") >= 0) {
    imax.value = String(parseInt(imaxInput.value, 10));
    saveBtns.ok("imax");
    return;
  }
  if (line.indexOf("IMAXSET") >= 0) {
    saveBtns.fail("imax", "电流范围不对", "没有保存。电流只能是 6 到 32 安");
    return;
  }
  if (line.indexOf("PLUGSET") >= 0 && line.indexOf("SW") >= 0) {
    plugHold.value = 0;
    plugDip.value = true;
    note.value = plug.value
      ? "已记住打开。拨码2 仍在强制开启"
      : "已记住关闭。拨码2 仍在强制开启，拨到 OFF 后才会关闭";
    return;
  }
  if (line.indexOf("PLUGSET") >= 0 && line.indexOf("OK") >= 0) {
    plugHold.value = 0;
    note.value = plug.value ? "即插即充已打开，断电后仍然有效" : "即插即充已关闭";
    return;
  }
  if (line.indexOf("PLUGSET") >= 0) {
    plugHold.value = 0;
    plug.value = !plug.value;
    note.value = "即插即充没有保存";
    return;
  }
  if (line.indexOf("WIFISWSET") >= 0 && line.indexOf("OK") >= 0) {
    wifiSwHold.value = 0;
    wifiNote.value = wifiOn.value
      ? (lteClosedBy === "wifi" ? "WiFi 已打开，4G 已关闭。断电后仍然有效" : "WiFi 已打开。断电后仍然有效")
      : (wifiClosedOcpp
        ? "已关闭 WiFi 和 OCPP。已保存的热点还在"
        : "WiFi 已关闭。已保存的热点还在");
    wifiClosedOcpp = false;
    if (lteClosedBy === "wifi") lteClosedBy = "";
    if (wifiOn.value) lteAfterOther();
    return;
  }
  if (line.indexOf("WIFISWSET") >= 0) {
    wifiSwHold.value = 0;
    wifiOn.value = !wifiOn.value;
    if (wifiClosedOcpp) ocppOn.value = true;
    wifiClosedOcpp = false;
    wifiNote.value = "WiFi 开关没有保存";
    if (lteClosedBy === "wifi") {
      lteClosedBy = "";
      lteAfterOther();
    }
    return;
  }
  if (line.indexOf("NETSTOPSET") >= 0 && line.indexOf("OK") >= 0) {
    netStopHold.value = 0;
    saveBtns.ok("netstop");
    return;
  }
  if (line.indexOf("NETSTOPSET") >= 0) {
    netStopHold.value = 0;
    saveBtns.fail("netstop", "时长不对", "没有保存。时长只能是 10 到 600 秒");
    send("NETSTOPGET");
    return;
  }
  if (line.indexOf("REBOOT") >= 0 && line.indexOf("OK") >= 0) {
    rebootNote.value = "充电桩正在重启";
    return;
  }
  if (line.indexOf("REBOOT") >= 0) {
    rebootNote.value = "重启没有发出";
    return;
  }
  if (line.indexOf("OCPPSWSET") >= 0 && line.indexOf("OK") >= 0) {
    ocppSwHold.value = 0;
    ocppNote.value = ocppOn.value
      ? "OCPP 已打开。断电后仍然有效"
      : "OCPP 已关闭。已保存的地址还在";
    return;
  }
  if (line.indexOf("OCPPSWSET") >= 0) {
    ocppSwHold.value = 0;
    ocppOn.value = !ocppOn.value;
    ocppNote.value = "OCPP 开关没有保存";
    return;
  }
  if (line.indexOf("TELSET") >= 0 && line.indexOf("OK") >= 0) {
    telemetryHold.value = 0;
    telemetryNote.value = telemetry.value
      ? (lteClosedBy === "tel"
        ? "遥测已打开，4G 已关闭。遥测串口每秒发送状态，断电后仍然有效"
        : "遥测已打开。遥测串口每秒发送状态，断电后仍然有效")
      : "遥测已关闭。遥测串口不再发送遥测数据";
    if (lteClosedBy === "tel") lteClosedBy = "";
    if (telemetry.value) lteAfterOther();
    return;
  }
  if (line.indexOf("TELSET") >= 0) {
    telemetryHold.value = 0;
    telemetry.value = !telemetry.value;
    telemetryNote.value = "遥测开关没有保存";
    if (lteClosedBy === "tel") {
      lteClosedBy = "";
      lteAfterOther();
    }
    return;
  }
  if (line.indexOf("CFGSET") >= 0 && line.indexOf("SW") >= 0) {
    maskDip.value = true;
    /* 已经存进去了，但拨码 1 还在强制屏蔽：拨到 OFF 并重新上电才按这个设置 → 重启生效。 */
    saveBtns.restart("cfg", "已记住。印刷拨码1 仍强制屏蔽接地和漏电，拨到 OFF 后重新上电才按这个设置");
    return;
  }
  if (line.indexOf("CFGSET") >= 0 && line.indexOf("OK") >= 0) {
    saveBtns.ok("cfg");
    return;
  }
  if (line.indexOf("CFGSET") >= 0 && line.indexOf("CPRELAY") >= 0) {
    saveBtns.fail("cfg", "CP 没有改", "电压和接地已保存。接触器吸合时不能改 CP，先停止充电再保存");
    return;
  }
  if (line.indexOf("CFGSET") >= 0 && line.indexOf("EARTH") >= 0) {
    saveBtns.fail("cfg", "接地阈值不对", "没有保存。接地故障阈值只能是 50 到 250 V");
    return;
  }
  if (line.indexOf("CFGSET") >= 0) {
    saveBtns.fail("cfg", "电压范围不对", "没有保存。过压不超过 320 V，欠压不低于 100 V，且比过压至少低 10 V");
    return;
  }
  /* AUTH 的应答和 "ACK <命令名> AUTH" 不在这里：applyLine 一开头就交给 applyAuthLine()
   * 了（2.7.2）。原来这里按“行里有 AUTH、没有 OK”认密码不对，把“已锁定”和“这条连接
   * 还没通过鉴权”也当成了密码不对，还删掉记住的密码。 */
  if (line.indexOf("CARDSET") >= 0 && line.indexOf("OK") >= 0) {
    cards.value[cardIndex.value] = String(cardInput.value || "");
    /* 「保存成功」在按钮上显示完再回卡列表（saveShown）。不是这个按钮发的就照旧。 */
    if (!saveBtns.ok("card") && page.value === "cardedit") page.value = "cards";
    return;
  }
  if (line.indexOf("CARDSET") >= 0) {
    saveBtns.fail("card", "卡号不对", "没有保存。卡号最长 10 位，只能是可见英文字符");
    return;
  }
  if (line.indexOf("QRSET") >= 0 && line.indexOf("OK") >= 0) {
    saveBtns.ok("qr");
    return;
  }
  if (line.indexOf("OCFWSET") >= 0 && line.indexOf("OK") >= 0) {
    saveBtns.ok("ocfw");
    return;
  }
  if (line.indexOf("OCFWSET") >= 0) {
    saveBtns.fail("ocfw", "版本号不对", "没有保存。版本号最长 20 位，只能是可见英文字符");
    return;
  }
  if (line.indexOf("QRSET") >= 0) {
    saveBtns.fail("qr", "内容不对", "没有保存。内容最长 47 个英文字符");
    return;
  }
  if (line.indexOf("OCPPSET") >= 0 && line.indexOf("OK") >= 0) {
    /* 桩自己重新连接平台，不用重启：「保存成功」，下面一行说明。存了地址的桩是自定义平台。 */
    if (ocppModeState.value === "ok") ocppMode.value = OCPP_MODE_CUSTOM;
    saveBtns.ok("ocpp", "已保存，正在重新连接");
    return;
  }
  if (line.indexOf("OCPPSET") >= 0) {
    saveBtns.fail("ocpp");
    return;
  }
  if (line.indexOf("WJOIN") >= 0 && line.indexOf("OK") >= 0) {
    return;
  }
  if (line.indexOf("WJOIN") >= 0 && (line.indexOf("FAIL") >= 0 || line.indexOf("BUSY") >= 0)) {
    stopWifiJoin(ackText(line));
    return;
  }
  /* 启动没被接受：继电器没有动，不用再挡着「停止」（charge-toggle-guard.js）。 */
  if (line.indexOf("ACK START REJECTED") === 0) {
    toggleRelease(toggleGuard, "START");
    toggleRefresh();
  }
  const text = ackText(line);
  if (!text) return;
  if (page.value === "wifi" || page.value === "pass") wifiNote.value = text;
  else if (page.value !== "cfg" && page.value !== "ocpp") note.value = text;
}
function ackText(line) {
  if (line.indexOf("OTA") >= 0) return "";
  if (line.indexOf("START") >= 0 && line.indexOf("REJECTED") >= 0) return "启动未被接受";
  if (line.indexOf("START") >= 0) return "已发出启动";
  if (line.indexOf("STOP") >= 0) return "已发出停止";
  if (line.indexOf("WSCAN") >= 0 && line.indexOf("FAIL") >= 0) return "搜索热点失败";
  if (line.indexOf("WSCAN") >= 0 && line.indexOf("BUSY") >= 0) return "正在搜索或连接，请稍等";
  if (line.indexOf("WSCAN") >= 0) return "正在搜索热点";
  if (line.indexOf("WJOIN") >= 0 && line.indexOf("FAIL") >= 0) return "没有保存成功";
  if (line.indexOf("WJOIN") >= 0 && line.indexOf("BUSY") >= 0) return "正在搜索或连接，请稍等";
  return "";
}
function applyCfg(line) {
  const part = line.trim().split(/\s+/);
  const nums = part.slice(1, 7).map((p) => Number(p));
  if (part.length < 7 || nums.some((n) => !Number.isFinite(n))) {
    if (part.length > 1 && Number.isFinite(Number(part[1]))) {
      cfgNote.value = "保护设置读失败，再打开一次";
    }
    return;
  }
  cfg.over = part[1];
  cfg.under = part[2];
  cfg.ab = part[3];
  cfg.bc = part[4];
  cfg.cd = part[5];
  cfg.ef = part[6];
  if (part.length >= 8) cfg.earth = part[7] === "1";
  if (part.length >= 9) cfg.leak = part[8] === "1";
  if (part.length >= 10) maskDip.value = part[9] === "1";
  if (part.length >= 11 && Number.isFinite(Number(part[10]))) cfg.earthMin = part[10];
  cfgNote.value = "这是充电桩里的保护设置，改完点保存";
}
const firmwareInput = ref(null);
const otaName = ref("");
const otaSize = ref(0);
const otaCrc = ref("");
const otaFileVer = ref("");
/* 文件的分区布局（1 老分区 / 2 新板，fw-layout.js）。和桩报的布局对不上不发。 */
const otaFileLayout = ref(0);
const otaNote = ref("发送过程中充电桩亮白灯快闪");
const otaNoteVars = ref(null);
const otaPhase = ref("");
const otaDone = ref(0);
const otaTotal = ref(0);
const otaElapsed = ref(0);
/* 心跳校时（固件 2.6.8 起，说明见 time-sync.js）。连着、密码通过、读到的固件版本不低于 2.6.8
 * 这三样齐了，才让 MainActivity 每秒的心跳带上手机时间；少一样就是纯 "HB"。
 * 旧固件带了时间不当心跳，所以版本没读到时不能开。旧壳子没有这个接口，跳过。
 * 固件升级从检查到发完这一段也关掉：发送队列里排着固件数据，带的时间到桩已经旧了，
 * 这一段也不另外发 SCHEDGET。 */
const otaBusy = computed(() =>
  otaPhase.value === "preparing" || otaPhase.value === "ready" || otaPhase.value === "sending");
const heartbeatTimed = computed(() =>
  linkReady.value && gateState.value === "ok" && !otaBusy.value && heartbeatCarriesTime(fw.value));
let zoneState = {};
watch(heartbeatTimed, (on) => {
  const evc = bridge();
  if (evc && typeof evc.heartbeatTime === "function") evc.heartbeatTime(!!on);
  zoneState = {};
});
/* 每来一条状态行看一次：心跳可能已经把桩的时区改成手机的了，重新读 SCHEDGET 把它拿回来。 */
function followZone() {
  if (zoneRereadDue(zoneState, heartbeatTimed.value, tzMin.value, phoneTzMinutes(), Date.now())) {
    send("SCHEDGET");
  }
}
let otaClock = 0;
const otaPercent = computed(() => otaTotal.value ? Math.min(100, Math.round(otaDone.value * 100 / otaTotal.value)) : 0);
const otaMinutes = computed(() => Math.floor(otaElapsed.value / 60));
const otaSeconds = computed(() => String(otaElapsed.value % 60).padStart(2, "0"));
function stopOtaClock() {
  if (!otaClock) return;
  clearInterval(otaClock);
  otaClock = 0;
}
function startOtaClock() {
  stopOtaClock();
  otaElapsed.value = 0;
  otaClock = setInterval(() => { otaElapsed.value += 1; }, 1000);
}
const chargeQuiet = ref(false);
const wifiQuiet = ref(false);
const ocppQuiet = ref(false);
// 桩给蓝牙升级的锁有 60 秒租期：这么久没有任何 OTA 命令就自动解锁并恢复 WiFi。
// 停在“确认后开始发送”这一步时没有命令在发，每 20 秒问一次状态续期。
// 发送中每包都是 OTA 命令，不用另外续。
setInterval(() => {
  if (page.value === "ota" && otaPhase.value === "ready" && typeof otaWait !== "function") {
    send("OTACHECK");
  }
}, 20000);
let otaImage = null;
let otaRun = 0;
let otaWait = null;
let downgradeAccepted = false;

function verLabel(text) {
  const raw = String(text || "").trim();
  if (!raw || raw === "—") return "";
  return raw.charAt(0) === "V" || raw.charAt(0) === "v" ? "V" + raw.slice(1) : "V" + raw;
}
function versionParts(text) {
  const m = String(text || "").replace(/^[Vv]/, "").match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : 0];
}
function isDowngrade(fileVer, pileVer) {
  const fileParts = versionParts(fileVer);
  const pileParts = versionParts(pileVer);
  if (!fileParts || !pileParts) return false;
  for (let i = 0; i < 3; i++) {
    if (fileParts[i] !== pileParts[i]) return fileParts[i] < pileParts[i];
  }
  return false;
}
function cStringAt(bytes, start) {
  let text = "";
  for (let i = start; i < bytes.length && text.length < 24; i++) {
    const c = bytes[i];
    if (c === 0) return text;
    if (c < 32 || c > 126) return "";
    text += String.fromCharCode(c);
  }
  return "";
}
function firmwareVersion(bytes) {
  const mark = "AC06VER=";
  for (let i = 0; i + mark.length < bytes.length; i++) {
    let found = true;
    for (let j = 0; j < mark.length; j++) {
      if (bytes[i + j] !== mark.charCodeAt(j)) {
        found = false;
        break;
      }
    }
    if (!found) continue;
    const text = cStringAt(bytes, i + mark.length);
    if (/^\d+\.\d+(?:\.\d+)?$/.test(text)) return text;
  }
  const bare = {};
  const withV = {};
  for (let i = 0; i + 5 < bytes.length; i++) {
    if (bytes[i] !== 0) continue;
    const text = cStringAt(bytes, i + 1);
    if (/^\d+\.\d+\.\d+$/.test(text)) bare[text] = true;
    const labeled = text.match(/^V(\d+\.\d+\.\d+)$/);
    if (labeled) withV[labeled[1]] = true;
  }
  const both = Object.keys(bare).filter((key) => withV[key]);
  return both.length === 1 ? both[0] : "";
}

function openOta() {
  page.value = "ota";
  if (!otaName.value) otaPhase.value = "";
}
function pickFirmware() {
  if (firmwareInput.value) firmwareInput.value.click();
}
function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xEDB88320) : (crc >>> 1);
    }
  }
  return (~crc) >>> 0;
}
function crc16(bytes) {
  let crc = 0xFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xA001) : (crc >>> 1);
    }
  }
  return crc & 0xFFFF;
}
function toHex(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i++) text += bytes[i].toString(16).padStart(2, "0");
  return text;
}
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function waitBle(pred, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (otaWait === finish) otaWait = null;
      resolve(null);
    }, ms);
    function finish(line) {
      if (!pred(line)) return false;
      clearTimeout(timer);
      otaWait = null;
      resolve(line);
      return true;
    }
    otaWait = finish;
  });
}
/* 发送固件期间把蓝牙连接间隔调短（HIGH），发完、失败、取消后调回 BALANCED。
 * 旧安装包的壳没有这个接口，手机或模组不接受也没关系，只是不提速。 */
function linkFast(on) {
  const api = bridge();
  try {
    if (api && typeof api.linkFast === "function") api.linkFast(!!on);
  } catch (e) {}
}
/* 协商到的 MTU。取不到按 23 算，也就是发一片等一片。 */
function linkMtu() {
  const api = bridge();
  try {
    if (api && typeof api.mtu === "function") return Number(api.mtu()) || 23;
  } catch (e) {}
  return 23;
}
/* 多片在途时，应答可能连着到。先全部收进队列，发送循环一条一条取，不会漏。 */
function otaAckQueue() {
  const acks = [];
  let wake = null;
  function collect(line) {
    const ack = parseDataAck(line);
    if (!ack) return false;
    acks.push(ack);
    if (wake) wake();
    return true;
  }
  otaWait = collect;
  return {
    wait(ms) {
      if (acks.length) return Promise.resolve(acks.shift());
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          wake = null;
          resolve(null);
        }, ms);
        wake = () => {
          clearTimeout(timer);
          wake = null;
          resolve(acks.shift());
        };
      });
    },
    close() {
      if (otaWait === collect) otaWait = null;
    },
  };
}
function roundTrip(command, pred, ms) {
  const pending = waitBle(pred, ms);
  send(command);
  return pending;
}
function quietFrom(line) {
  const part = line.trim().split(/\s+/);
  const base = part[0] === "ACK" ? 2 : 1;
  chargeQuiet.value = part[base] === "1";
  wifiQuiet.value = part[base + 1] === "1";
  ocppQuiet.value = part[base + 2] === "1";
}
function onFirmwareFile(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => loadFirmwareBytes(file.name, new Uint8Array(reader.result));
  reader.readAsArrayBuffer(file);
}
/* 云端固件（CloudFw.vue）下载、校验好的字节：和本机选的文件走同一条路。升级进行中不换文件。 */
function onCloudFirmware(got) {
  if (otaBusy.value || !got || !got.bytes) return;
  loadFirmwareBytes(got.name, got.bytes);
}
/* 选好的固件（本机文件或云端下载）：大小、类型、分区检查，通过后等「开始升级」。 */
function loadFirmwareBytes(fileName, raw) {
  {
    const file = { name: fileName };
    const size = (raw.length + 3) & ~3;
    if (size < 8 || size > FIRMWARE_MAX) {
      otaImage = null;
      otaName.value = "";
      otaPhase.value = "";
      otaFileLayout.value = 0;
      otaNote.value = "文件不能超过 240 KB";
      return;
    }
    const image = new Uint8Array(size);
    image.set(raw);
    for (let i = raw.length; i < size; i++) image[i] = 0xFF;
    /* 合并后：只收 AC06 的固件（文件里有 AC06VER=），M01 的拦在这里，不发 OTAPREP（ota-guard.js）。 */
    const typeError = firmwareTypeError("ac06", image);
    if (typeError) {
      otaImage = null;
      otaName.value = file.name;
      otaSize.value = raw.length;
      otaCrc.value = "";
      otaFileVer.value = "";
      otaPhase.value = "";
      otaFileLayout.value = 0;
      otaNoteVars.value = null;
      otaNote.value = typeError;
      return;
    }
    const layout = firmwareLayout(image);
    if (!layout) {
      otaImage = null;
      otaName.value = file.name;
      otaSize.value = raw.length;
      otaCrc.value = "";
      otaPhase.value = "";
      otaFileLayout.value = 0;
      otaNote.value = "这个文件不是本充电桩的应用固件";
      return;
    }
    otaImage = image;
    otaFileLayout.value = layout;
    otaName.value = file.name;
    otaSize.value = image.length;
    otaFileVer.value = firmwareVersion(image);
    otaCrc.value = crc32(image).toString(16).padStart(8, "0");
    otaPhase.value = "file";
    downgradeAccepted = false;
    otaNoteVars.value = null;
    otaDone.value = 0;
    otaTotal.value = 0;
    stopOtaClock();
    otaElapsed.value = 0;
    chargeQuiet.value = false;
    wifiQuiet.value = false;
    ocppQuiet.value = false;
    otaNote.value = "发送过程中充电桩亮白灯快闪";
  }
}
function acceptDowngrade() {
  downgradeAccepted = true;
  beginUpgrade();
}
function cancelDowngrade() {
  downgradeAccepted = false;
  otaNoteVars.value = null;
  otaPhase.value = "file";
  otaNote.value = "发送过程中充电桩亮白灯快闪";
}
async function beginUpgrade() {
  if (!otaImage || firmwareTypeError("ac06", otaImage)) return;
  if (!downgradeAccepted && isDowngrade(otaFileVer.value, fw.value)) {
    otaNoteVars.value = { from: verLabel(fw.value), to: verLabel(otaFileVer.value) };
    otaNote.value = "版本从 {from} 降低到 {to}，是否确认降级升级？";
    otaPhase.value = "downgrade";
    return;
  }
  downgradeAccepted = false;
  otaNoteVars.value = null;
  const run = ++otaRun;
  otaPhase.value = "preparing";
  otaNote.value = "正在停充，并暂停 WiFi 和 OCPP。已保存的开关不会改。";
  chargeQuiet.value = false;
  wifiQuiet.value = false;
  ocppQuiet.value = false;
  const deadline = Date.now() + 20000;
  let primed = false;
  while (Date.now() < deadline) {
    if (run !== otaRun) return;
    const line = await roundTrip(primed ? "OTACHECK" : "OTAPREP", (text) => {
      return text.indexOf("ACK OTAPREP ") === 0 || text.indexOf("ACK OTACHECK ") === 0;
    }, 1500);
    if (run !== otaRun) return;
    if (line) {
      primed = true;
      quietFrom(line);
      /* 3.0.0：桩报自己的分区布局（没有那一段就是老分区 L1）。和文件对不上就不发，
       * 放开桩的升级准备，原来的程序照常跑。 */
      const mismatch = layoutMismatchNote(otaFileLayout.value, pileLayoutFrom(line));
      if (mismatch) {
        send("OTAABORT");
        otaPhase.value = "mismatch";
        otaNote.value = mismatch;
        return;
      }
    }
    if (chargeQuiet.value && wifiQuiet.value && ocppQuiet.value) {
      otaPhase.value = "ready";
      otaNote.value = "充电已停，WiFi 和 OCPP 已暂停。确认后开始发送。重启后按原来的设置恢复，不用重新配置。";
      return;
    }
    await delay(400);
  }
  if (run !== otaRun) return;
  otaPhase.value = "prepfail";
  otaNote.value = "还有项目没有关掉，不能开始发送";
}
async function confirmUpgrade() {
  if (otaPhase.value !== "ready" || !otaImage) return;
  const run = ++otaRun;
  const image = otaImage;
  const chunk = OTA_CHUNK;
  const total = Math.ceil(image.length / chunk);
  otaPhase.value = "sending";
  otaDone.value = 0;
  otaTotal.value = total;
  otaNote.value = "正在发送固件";
  startOtaClock();
  let started = null;
  for (let attempt = 1; attempt <= 5; attempt++) {
    if (run !== otaRun) return;
    started = await roundTrip("OTASTART\t" + image.length + "\t" + otaCrc.value, (text) => {
      return text.indexOf("ACK OTASTART ") === 0;
    }, 8000);
    if (started && started.indexOf("OK") >= 0) break;
    if (started && started.indexOf("BUSY") >= 0) {
      await delay(500);
      continue;
    }
    break;
  }
  if (run !== otaRun) return;
  if (!started || started.indexOf("OK") < 0) {
    stopOtaClock();
    otaElapsed.value = 0;
    otaPhase.value = "ready";
    otaNote.value = "充电桩没有进入升级";
    return;
  }
  const ackQueue = otaAckQueue();
  let sent = "fail";
  linkFast(true);
  try {
    sent = await sendOtaChunks({
      total,
      window: otaWindowFor(linkMtu()),
      now: () => Date.now(),
      alive: () => run === otaRun,
      progress: (count) => { otaDone.value = count; },
      waitAck: (ms) => ackQueue.wait(ms),
      send(seq) {
        const offset = seq * chunk;
        const slice = image.subarray(offset, Math.min(offset + chunk, image.length));
        send("OTADATA\t" + seq + "\t" + offset + "\t" +
          crc16(slice).toString(16).padStart(4, "0") + "\t" + toHex(slice));
      },
    });
  } finally {
    ackQueue.close();
    /* 取消、失败、蓝牙断开都从这里走。发完也先调回去：OTAEND 之后桩马上重启。 */
    linkFast(false);
  }
  if (sent === "cancel" || run !== otaRun) return;
  if (sent !== "done") {
    send("OTAABORT");
    stopOtaClock();
    otaPhase.value = "error";
    otaNote.value = "传输文件错误，请靠近充电桩重试";
    return;
  }
  let ended = false;
  let refused = false;
  for (let attempt = 1; attempt <= 5; attempt++) {
    if (run !== otaRun) return;
    const line = await roundTrip("OTAEND", (text) => text.indexOf("ACK OTAEND ") === 0, 8000);
    /* t443u：新固件收齐后按型号块认镜像，不是本型号的回 "ACK OTAEND FAIL MODEL"（文件完整，重发也没用）。 */
    if (line && /\bMODEL\b/.test(line)) {
      refused = true;
      break;
    }
    if (line && line.indexOf("OK") >= 0) {
      ended = true;
      break;
    }
    if (line && (line.indexOf("CRC") >= 0 || line.indexOf("FAIL") >= 0 || line.indexOf("SHORT") >= 0)) {
      break;
    }
  }
  if (run !== otaRun) return;
  if (!ended) {
    send("OTAABORT");
    stopOtaClock();
    otaPhase.value = "error";
    otaNote.value = refused ? "充电桩拒收：这个文件不是这种充电桩的固件，没有升级" : "传输文件错误，请靠近充电桩重试";
    return;
  }
  stopOtaClock();
  otaPhase.value = "done";
  otaNote.value = "文件已校验通过，充电桩正在升级并重启";
}
function applyLine(line) {
  if (applyAuthLine(line)) return;
  /* 3.05 WiFi 的 IP 设置：ACK WIP / ACK WIPSET 只交给等着的 WiFi 页。 */
  if (parseWipLine(line) !== null) {
    if (typeof scrWait === "function") scrWait(line);
    return;
  }
  /* 3.05 OCPP 默认系统 / 自定义：ACK OCPPMODE / ACK OCPPMODESET 交给等着的 OCPP 页；屏上改了模式时
   * 桩主动推一行 ACK OCPPMODE，OCPP 页开着就跟上。 */
  if (/^ACK BASIC(?:SET)? /.test(line)) {
    if (typeof scrWait === "function") scrWait(line);
    return;
  }
  const ocppModeLine = parseOcppModeLine(line);
  if (ocppModeLine !== null) {
    if (typeof scrWait === "function") scrWait(line);
    else if (ocppModeLine.kind === "get" && page.value === "ocpp" && ocppModeState.value === "ok") {
      ocppMode.value = ocppModeLine.mode;
    }
    return;
  }
  if (typeof otaWait === "function" && otaWait(line)) return;
  /* 改密码在等的行；没人等的时候 PINSET / SUPER 的应答也不往下走。 */
  if (parsePinLine(line) !== null) {
    if (typeof pinWait === "function") pinWait(line);
    return;
  }
  /* 授时在等的行（开关状态）照常往下走，界面上的开关也跟着更新。 */
  if (typeof timeWait === "function") timeWait(line);
  if (parseTimeAck(line) !== null) return;
  /* 4G 在等的行（四个开关、APN、状态、ACK）照常往下走，界面跟着更新。 */
  if (typeof lteWait === "function") lteWait(line);
  if (parseLteAck(line) !== null) return;
  if (parseLteSwitch(line) !== null) {
    /* LTEGET 的应答，或者桩因为 WiFi、遥测被打开把 4G 关掉后补的那一行。 */
    if (Date.now() >= lteHold.value) lteOn.value = parseLteSwitch(line);
    if (lteState.value === "idle" || lteState.value === "unsupported" || lteState.value === "silent") lteState.value = "ok";
    if (!lteOn.value) lteHome.value = null;
    return;
  }
  if (parseLteBrief(line) !== null) {
    lteHome.value = parseLteBrief(line);
    return;
  }
  if (parseLteStat(line) !== null) {
    if (page.value === "lte") lteStat.value = parseLteStat(line);
    return;
  }
  if (parseLteCell(line) !== null) {
    if (page.value === "lte") lteCell.value = parseLteCell(line);
    return;
  }
  if (parseApn(line) !== null) {
    if (page.value === "lte" && !lteApnDirty.value && !lteBusy.value) fillApn(parseApn(line));
    return;
  }
  if (parseModver(line) !== null) {
    if (typeof modverWait === "function") modverWait(line);
    return;
  }
  if (parseScrLangAck(line) !== null) {
    const got = parseScrLangAck(line);
    if (typeof scrWait === "function") scrWait(line);
    else if (got.kind === "get" && got.lang !== null && !scrLangSaving.value) {
      scrLang.value = got.lang;
      scrLangKnown.value = true;
    }
    return;
  }
  if (parseScrThemeAck(line) !== null) {
    const got = parseScrThemeAck(line);
    if (typeof scrWait === "function") scrWait(line);
    else if (got.kind === "get" && got.theme !== null && !scrThemeSaving.value) {
      scrTheme.value = got.theme;
      scrThemeKnown.value = true;
    }
    return;
  }
  if (parsePhaseLine(line) !== null) {
    const got = parsePhaseLine(line);
    if (typeof scrWait === "function") scrWait(line);
    else if (got.kind === "get" && !phaseSaving.value) {
      phaseNow.value = got.phase;
      phaseKnown.value = true;
    }
    return;
  }
  if (parseGbStopLine(line) !== null) {
    /* ACK GBSTOPGET / ACK GBSTOPSET：交给等着的人（设置页、一键配置在更前面已经拿走了）。
     * 不往下走到 applyAck：那里按“行里有 STOP”认成“已发出停止”。 */
    const got = parseGbStopLine(line);
    if (typeof scrWait === "function") scrWait(line);
    else if (got.kind === "get" && !gbStopSaving.value) {
      gbStopOn.value = got.on;
      gbStopKnown.value = true;
    }
    return;
  }
  if (parseTzAck(line) !== null) {
    if (typeof tzWait === "function") tzWait(line);
    return;
  }
  if (parseTimeGet(line) !== null) {
    if (typeof clkWait === "function") clkWait(line);
    return;
  }
  /* 旧固件存时区走 SCHEDGET / SCHEDSET：这两种行照常往下走，界面跟着更新。 */
  if (typeof tzWait === "function" &&
      (parseSchedLine(line) !== null || /^ACK\s+SCHEDSET(\s|$)/.test(line))) tzWait(line);
  if (line === "APDONE") {
    wifiNote.value = aps.value.length ? "点一个热点，再填密码" : "没有搜到热点";
    return;
  }
  if (line.indexOf("AP ") === 0) {
    const body = line.slice(3);
    const space = body.indexOf(" ");
    const rssi = space > 0 ? body.slice(0, space).trim() : "";
    const ssid = space > 0 ? saneSsid(body.slice(space + 1).trim()) : null;
    if (/^-?\d+$/.test(rssi) && ssid) aps.value.push({ rssi, ssid });
    wifiNote.value = "已找到 " + aps.value.length + " 个热点";
    return;
  }
  if (line.indexOf("LIVE ") === 0) {
    const part = line.trim().split(/\s+/);
    const earth = Number(part[1]);
    const cp = Number(part[2]);
    if (Number.isFinite(earth)) earthLive.value = earth.toFixed(1);
    if (Number.isFinite(cp)) cpLive.value = cp.toFixed(2);
    wifiRssiNow = liveRssi(line);
    wifiRssiPending = liveRssiPending(line);
    showWifiStatus();
    {
      /* 严格模式：设置、是不是正在等车、还剩多久（旧固件没有这三个字段）。 */
      const gb = liveGbStop(line);
      if (gb) {
        if (!gbStopSaving.value) {
          gbStopOn.value = gb.on;
          gbStopKnown.value = true;
        }
        stopLive(stopGuard, gb, Date.now());
        stopRefresh(Date.now());
      }
    }
    return;
  }
  if (line.indexOf("WCFG ") === 0) {
    const body = line.slice(5);
    const space = body.indexOf(" ");
    const link = space < 0 ? body.trim() : body.slice(0, space).trim();
    const ssid = space < 0 ? "" : body.slice(space + 1).trim();
    /* 4G 关着时桩每秒发的是 WCFG：首页那一块换回 WiFi。 */
    lteHome.value = null;
    applyWifiConfig(link, ssid);
    return;
  }
  if (line.indexOf("FLT ") === 0) {
    const token = line.slice(4).trim();
    faultText.value = !token || token === "NONE" ? "" : faultLabel(token);
    if (faultText.value) note.value = faultText.value;
    return;
  }
  if (line === "ORDDONE") {
    return;
  }
  if (line.indexOf("ORD ") === 0) {
    const part = line.split(" ");
    if (part.length >= 6) {
      orders.value.push({
        start: parseInt(part[2], 10) || 0,
        end: parseInt(part[3], 10) || 0,
        wh: parseInt(part[4], 10) || 0,
        ca: parseInt(part[5], 10) || 0,
        stop: part.length >= 7 ? part[6] : "NONE",
        dur: part.length >= 8 ? parseInt(part[7], 10) : null,
        via: part.length >= 9 ? part[8] : "",
        user: part.length >= 10 ? orderUser(part[9]) : "",
        id: part.length >= 11 && part[10] !== "-" ? part[10] : ""
      });
    }
    return;
  }
  if (line.indexOf("SCHED ") === 0) {
    const part = line.split(" ");
    if (part.length >= 7) {
      clockReady.value = part[1] === "1";
      tzMin.value = parseInt(part[2], 10) || 0;
      tzKnown.value = true;
      schedSaved.known = true;
      schedSaved.mode = parseInt(part[3], 10) || 0;
      schedSaved.hour = part[4];
      schedSaved.minute = part[5];
      schedSaved.armed = parseInt(part[6], 10) || 0;
      if (!schedDirty.value) {
        schedMode.value = schedSaved.mode;
        schedHour.value = part[4];
        schedMinute.value = part[5];
      }
      schedArmed.value = schedSaved.armed;
      menuGot.sched = true;
      if (page.value === "sched") {
        schedNote.value = clockReady.value
          ? "这是充电桩里保存的预约。钟点按充电桩的时区。"
          : "充电桩还没有时间，不能预约。";
      }
    }
    return;
  }
  if (line.indexOf("CARD\t") === 0 || line === "CARD") {
    const got = splitCardLine(line);
    const next = got.cards;
    if (got.fields > 5) cardWide.value = true;
    cards.value = next;
    if (page.value === "cardedit") cardInput.value = next[cardIndex.value] || "";
    if (page.value === "cards" || page.value === "cardedit") {
      cardNote.value = "这是充电桩里保存的本地卡，点一张填写";
    }
    return;
  }
  if (line.indexOf("QR ") === 0) {
    const body = line.slice(3);
    const tab = body.indexOf("\t");
    const flag = (tab < 0 ? body : body.slice(0, tab)).trim();
    menuGot.qr = true;
    qrOn.value = flag === "1";
    qrText.value = tab < 0 ? "" : body.slice(tab + 1);
    if (page.value === "qr") {
      qrNote.value = "这是充电桩里保存的二维码，改完点保存";
    }
    return;
  }
  if (line.indexOf("OCFW ") === 0) {
    const body = line.slice(5);
    const tab = body.indexOf("\t");
    const flag = (tab < 0 ? body : body.slice(0, tab)).trim();
    menuGot.ocfw = true;
    ocfwOn.value = flag === "1";
    ocfwText.value = tab < 0 ? "" : body.slice(tab + 1);
    if (page.value === "ocfw") {
      ocfwNote.value = "这是上报给平台的版本号，改完点保存";
    }
    return;
  }
  if (line.indexOf("WIFISW ") === 0) {
    menuGot.wifi = true;
    const on = line.slice(7).trim() === "1";
    if (Date.now() >= wifiSwHold.value) {
      wifiOn.value = on;
    }
    return;
  }
  if (line.indexOf("OCPPSW ") === 0) {
    menuGot.ocpp = true;
    const on = line.slice(7).trim() === "1";
    if (Date.now() >= ocppSwHold.value) {
      ocppOn.value = on;
    }
    return;
  }
  if (line.indexOf("NETSTOP ") === 0) {
    const part = line.split(" ");
    menuGot.netstop = true;
    if (Date.now() >= netStopHold.value && part.length >= 3) {
      const sec = parseInt(part[2], 10);
      netStopOn.value = part[1] === "1";
      if (sec >= 10 && sec <= 600) netStopSec.value = String(sec);
    }
    if (page.value === "netstop") {
      netStopNote.value = "这是充电桩里保存的设置，改完点保存";
    }
    return;
  }
  if (line.indexOf("TEL ") === 0) {
    menuGot.tel = true;
    const on = line.slice(4).trim() === "1";
    if (Date.now() >= telemetryHold.value) {
      telemetry.value = on;
      if (page.value === "telemetry") {
        telemetryNote.value = on
          ? "遥测已打开。遥测串口每秒发送状态，断电后仍然有效"
          : "遥测已关闭。遥测串口不再发送遥测数据";
      }
    }
    return;
  }
  if (line.indexOf("IMAX ") === 0) {
    menuGot.imax = true;
    const amp = line.slice(5).trim();
    if (amp) {
      imax.value = amp;
      imaxInput.value = amp;
    }
    return;
  }
  if (line.indexOf("OCPP ") === 0) {
    const url = line.slice(5).trim();
    if (url !== "-" && !/^wss?:\/\/\S+$/i.test(url)) return;
    ocppUrl.value = url === "-" ? "" : url;
    ocppNote.value = ocppUrl.value
      ? "这是充电桩里保存的地址，改完点保存"
      : "还没有地址。填好 ws(s):// 地址并保存后才会连接";
    return;
  }
  if (line.indexOf("CFG ") === 0) {
    applyCfg(line);
    return;
  }
  if (line.indexOf("ACK ") === 0) {
    applyAck(line);
    return;
  }
  if (line.indexOf("STAT ") === 0) applyStat(line);
}

function handle(msg) {
  if (!msg || !msg.t) return;
  if (msg.t === "devs") {
    /* 先后由 scan-list.js 定（平滑 + 回差 + 按住不动），不再每次按最新 rssi 直接排。 */
    devices.value = scanList.update(msg.list || [], Date.now());
    return;
  }
  if (msg.t === "kind") {
    /* m01 在三端原生桥里是协议名，不能拿它覆盖更具体的机型。 */
    if (!linkKind) onKind(msg.s === TYPE_M01 && mod.value === "m01" ? motorType.value : msg.s);
    return;
  }
  /* 换模块：断开以后手机那一层报的 page "scan"、“蓝牙已断开”不交给页面。 */
  if (switching || settling) {
    if (switching && msg.t === "page" && msg.s === "scan") finishSwitch();
    if (msg.t === "scan") scanning.value = !!msg.on;
    return;
  }
  /* 老壳可能不报 kind。新壳也要读后续 SYS 才能确认具体机型。 */
  if (msg.t === "line") {
    const current = linkKind || (mod.value === "m01" ? motorType.value : "");
    const type = typeFromStatus(msg.s, current);
    if (type) onKind(type);
  }
  if (switching || settling) return;
  if (probing) {
    /* 认类型的那一次连接：连上了先不走 AC06 的密码流程，等状态行。 */
    if (msg.t === "page" && msg.s === "charge") return;
    if (msg.t === "line") return;
    if (msg.t === "page" && msg.s === "scan") {
      clearTimeout(probing.timer);
      probing = null;
    }
  }
  if (mod.value === "m01") {
    if (msg.t === "scan") {
      scanning.value = !!msg.on;
      return;
    }
    if (m01Ref.value) m01Ref.value.handle(msg);
    return;
  }
  if (msg.t === "note") {
    if (noteAfterDrop && msg.s === "蓝牙已断开") {
      note.value = noteAfterDrop;
      noteAfterDrop = "";
      return;
    }
    // 两端都用原始广播名拼接连接提示。M 系列已在上面转交，探测期间不猜机型。
    note.value = !probing && linkItem && msg.s?.startsWith("正在连接 ")
      ? "正在连接 " + linkShownName.value : msg.s || "";
    return;
  }
  if (msg.t === "page") {
    if (firstSkinPick.value && (!msg.s || msg.s === "scan")) {
      scanning.value = false;
      return;
    }
    page.value = msg.s || "scan";
    if (page.value === "scan") scanning.value = false;
    /* 新的一次连接：上一台桩的固件版本不能留着。心跳带不带时间按版本定（见 heartbeatTimed），
     * 这一台要是旧固件、状态行又不带版本，留着旧值就会对它发带时间的心跳，把连接弄断。 */
    if (msg.s === "charge" && !linkReady.value) {
      fw.value = "—";
      resetGateSession();
    }
    if (msg.s === "charge") linkReady.value = true;
    if (msg.s === "charge" && gateState.value !== "ok") {
      const pass = /^\d{6}$/.test(gatePass.value) ? gatePass.value : savedGate();
      if (/^\d{6}$/.test(pass)) {
        if (gateAuto.value) {
          page.value = "scan";
          note.value = "正在连接并核对已保存的密码";
        } else {
          page.value = "gate";
          gateNote.value = "正在核对密码";
        }
        sendAuth(pass, true);
      } else {
        gateAuto.value = false;
        page.value = "gate";
        gateNote.value = "请输入充电桩屏幕上的 6 位管理员密码";
      }
      return;
    }
    if (page.value === "charge") {
      send("SCHEDGET");
      send("TELGET");
      if (gateState.value === "ok") startTimeSync();
    }
    if (page.value === "scan") {
      stopTimeSync();
      wifiJoinWanted = "";
      stopWifiJoin("");
      linkReady.value = false;
      fw.value = "—";
      resetGateSession();
      stopGateLock();
      if (!gateAuto.value) {
        gateState.value = "unknown";
        gateEnter.value = false;
      }
      startScan();
    }
    return;
  }
  if (msg.t === "scan") {
    scanning.value = !!msg.on;
    return;
  }
  if (msg.t === "export") {
    exportDone(msg);
    return;
  }
  if (msg.t === "line") applyLine(msg.s || "");
}

defineExpose({ handle });
</script>

<style>
* { box-sizing: border-box; }
html, body, #app { margin: 0; height: 100%; background: var(--bg, #090b10); color: var(--text, #f4f6fb); transition: background-color 0.2s ease, color 0.2s ease; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; -webkit-font-smoothing: antialiased; }
button, input, textarea, select { font: inherit; color: inherit; }
.app { min-height: 100%; padding: 20px 18px 28px; background-color: var(--bg, #090b10); background-image: var(--bg-glow); background-repeat: no-repeat; display: flex; flex-direction: column; }
.scan { flex: 1; display: flex; flex-direction: column; }
.app.scan-page { height: 100%; overflow: hidden; }
.app.scan-page .top { flex: 0 0 auto; }
.app.scan-page .scan { flex: 1 1 auto; min-height: 0; overflow: hidden; }
.scan-head { display: flex; align-items: center; gap: 8px; }
.radar-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--accent, #f5c400); box-shadow: 0 0 0 0 var(--accent-soft); animation: radarPulse 1.6s ease-out infinite; }
@keyframes radarPulse {
  0% { box-shadow: 0 0 0 0 var(--accent-border); }
  70% { box-shadow: 0 0 0 8px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}
.scan-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; display: flex; flex-direction: column; gap: 12px; }
.scan-dock { flex: none; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px 10px; padding-top: 12px; }
/* t441u：底部按钮区两列：主按钮、隐私协议、版本行占满一行；「添加联网充电桩」「没搜到，关闭重试」各占半行，字小一号。 */
.scan-dock > .scan-main, .scan-dock > .privacy-link, .scan-dock > p { grid-column: 1 / -1; }
.scan-dock > .scan-main > .go { width: 100%; }
.scan-dock > .scan-two { padding: 12px 8px; font-size: 15px; line-height: 1.25; overflow-wrap: anywhere; }
.scan-list > .card { flex: none; }
.scan-list { padding-bottom: 16px; scroll-padding-bottom: 16px; }
.iot-row span { flex: 1; min-width: 0; }
.iot-row strong { white-space: normal; overflow-wrap: anywhere; word-break: break-all; line-height: 1.3; }
.iot-row { -webkit-touch-callout: none; -webkit-user-select: none; user-select: none; }
.iot-row small { display: block; }
.iot-mask { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 30; display: flex; align-items: flex-end; justify-content: center;
  padding: 16px; padding-bottom: calc(16px + env(safe-area-inset-bottom)); background: var(--mask, rgba(0, 0, 0, 0.72)); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.iot-mask.center { align-items: center; padding: 24px; }
.iot-sheet { display: flex; flex-direction: column; gap: 10px; width: 100%; max-width: 420px; padding: 20px 16px 16px; background: var(--surface-sheet, #161616);
  border: 1px solid var(--accent-border, #f5c400); border-radius: 20px; box-shadow: var(--shadow-sheet); }
.iot-sheet-title { margin: 0; font-size: 17px; font-weight: 700; line-height: 1.35; text-align: center; color: var(--accent-text, #f5c400); overflow-wrap: anywhere; }
.iot-sheet-sub { margin: -6px 0 2px; font-size: 13px; text-align: center; color: var(--text-3, #9a9a9a); }
.iot-act { width: 100%; border-radius: 14px; padding: 14px 8px; border: 1px solid var(--border-strong, #3a3a3a); background: var(--surface, #000); color: var(--text, #fff); font-size: 16px; font-weight: 600; }
.iot-act.warn { color: var(--warn, #f0a020); }
.iot-act.cancel { margin-top: 4px; border-color: var(--accent-border, #f5c400); color: var(--accent-text, #f5c400); }
.iot-confirm { display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 360px; padding: 22px 18px 18px; background: var(--surface-sheet, #161616);
  border: 1px solid var(--warn, #f0a020); border-radius: 20px; box-shadow: var(--shadow-sheet); }
.iot-confirm-text { margin: 0; font-size: 17px; font-weight: 700; line-height: 1.45; text-align: center; color: var(--warn, #f0a020); overflow-wrap: anywhere; }
.iot-confirm .note { margin: 0; text-align: center; }
.ghost.iot-scan { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 4px; }
.ghost.iot-scan svg { flex: none; color: var(--accent-text, #f5c400); }
.iot-scan-raw bdi { overflow-wrap: anywhere; word-break: break-all; }
.iot-pile .iot-title { margin: 0; font-size: 20px; font-weight: 750; line-height: 1.25; color: var(--text, #fff);
  white-space: normal; overflow-wrap: anywhere; word-break: break-all; }
em.alias-name { max-width: 45%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.device.pile.iot-row em.iot-badge { flex: none; white-space: nowrap; font-style: normal; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; }
.device.pile.iot-row em.iot-on { background: var(--ok-soft); color: var(--ok, #3ccf6e); }
.device.pile.iot-row em.iot-off { background: var(--warn-soft); color: var(--warn, #f0a020); }
.device.pile.iot-row em.iot-busy { background: var(--surface-2); color: var(--text-3, #b0b0b0); }
.iot-pile .iot-head { display: flex; flex-direction: column; gap: 6px; padding: 16px; background: var(--surface); border: 1px solid var(--border); border-radius: 18px; box-shadow: var(--shadow-card); }
.iot-pile .note.iot-on { color: var(--ok, #3ccf6e); opacity: 1; font-weight: 600; }
.iot-pile .times.three strong { overflow-wrap: anywhere; line-height: 1.25; }
.iot-pile .iot-fw-pick { display: flex; flex-direction: column; gap: 8px; }
.iot-pile .iot-fw-url { color: var(--text-3, #9a9a9a); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
.iot-pile .note.iot-fine { font-size: 13px; }
.iot-pile .text.alone { margin-top: 10px; }
.iot-pile .iot-guns { grid-template-columns: repeat(auto-fit, minmax(80px, 1fr)); }
.privacy-link { margin-top: auto; background: none; border: 0; color: var(--accent-text, #f5c400); padding: 22px 0 4px; font-size: 13px; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.scan-dock .privacy-link { margin-top: 0; padding: 4px 0 0; }
.pile span { flex: 1; min-width: 0; }
.pile-mark { width: 48px; height: 64px; flex: none; color: var(--text, #f2f2f2); padding: 5px; border-radius: 14px; background: var(--surface-2); border: 1px solid var(--border-2); }
.device.pile em { flex: none; background: var(--surface-2); color: var(--text-2, #9a9a9a); font-size: 12px; font-weight: 650; padding: 4px 9px; border-radius: 999px; font-variant-numeric: tabular-nums; }
.device.pile .kind { display: inline-block; width: fit-content; margin-top: 4px; padding: 2px 9px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-text, #f5c400); font-size: 12px; font-weight: 650; }
.device.pile.kind-unknown .kind { background: var(--surface-2); color: var(--text-3, #9a9a9a); }
.note.warn { color: var(--warn, #f0a020); opacity: 1; font-weight: 550; }
.skin-btn {
  display: flex; align-items: center; justify-content: center; width: 36px; height: 36px; padding: 0;
  background: var(--surface); border: 1px solid var(--accent-border, #f5c400); color: var(--accent-text, #f5c400);
  border-radius: 999px; box-shadow: var(--shadow-card); -webkit-tap-highlight-color: transparent;
  transition: transform 0.12s ease, background-color 0.15s ease;
}
.skin-btn:active { transform: scale(0.92); background: var(--surface-2); }
.lang { background: var(--surface); border: 1px solid var(--accent-border, #f5c400); color: var(--accent-text, #f5c400); border-radius: 999px; padding: 6px 13px; font-size: 13px; font-weight: 650; box-shadow: var(--shadow-card); -webkit-tap-highlight-color: transparent; }
.lang:active { background: var(--surface-2); }
.wait { display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; box-shadow: var(--shadow-card); }
.wait p { margin: 0; color: var(--text-2); }
.spin { width: 22px; height: 22px; flex: none; border: 3px solid var(--border-strong, #333); border-top-color: var(--accent, #f5c400); border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
button:disabled, input:disabled { opacity: 0.45; }
.privacy-wrap { color: var(--policy-text, #1c2430); }
.app.privacy-page { height: 100%; overflow: hidden; padding-bottom: 12px; }
.app.privacy-page .top { flex: 0 0 auto; }
.app.privacy-page .privacy-wrap { flex: 1 1 auto; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; }
.top { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; }
.logo { display: block; }
.top > div { min-width: 0; }
.sub { margin: 4px 0 0; font-size: 18px; font-weight: 700; line-height: 1.3; color: var(--text); overflow-wrap: anywhere; }
.text { background: none; border: 0; color: var(--accent-text, #f5c400); font-weight: 650; padding: 8px 4px; -webkit-tap-highlight-color: transparent; }
.top-acts { display: flex; align-items: center; gap: 8px; flex: none; }
.top-gear { display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; padding: 0; margin-inline-end: 2px;
  background: var(--surface); border: 1px solid var(--border); border-radius: 999px; color: var(--accent-text, #f5c400); box-shadow: var(--shadow-card); -webkit-tap-highlight-color: transparent; }
.top-gear:active { opacity: 0.7; transform: scale(0.94); }
.alone { display: block; margin: 18px auto 0; }
.body { display: flex; flex-direction: column; gap: 12px; }
.note { margin: 0; color: var(--text-2, #fff); line-height: 1.48; font-size: 14px; }
.empty { color: var(--text-3, #fff); text-align: center; margin-top: 32px; padding: 24px 16px; background: var(--surface); border: 1px dashed var(--border-strong); border-radius: 18px; }
.card { width: 100%; text-align: start; background: var(--surface, #111); border: 1px solid var(--border, #2a2a2a); border-radius: 18px; padding: 15px 16px; box-shadow: var(--shadow-card); transition: transform 0.12s ease, border-color 0.15s ease, background-color 0.15s ease; }
button.card:active:not(:disabled) { transform: scale(0.99); background: var(--surface-2); }
.device { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.device strong, .device small { display: block; }
.device strong { font-size: 16px; font-weight: 680; color: var(--text); }
.device small { margin-top: 4px; color: var(--text-3); font-size: 13px; line-height: 1.35; }
.device em { color: var(--accent-text, #f5c400); font-style: normal; font-weight: 700; }
.device em.ver { flex: none; max-width: 55%; font-size: 14px; text-align: end; overflow-wrap: anywhere; direction: ltr; }
.verkey { display: block; color: var(--text-3); font-size: 13px; }
.clkval { font-size: 26px; font-variant-numeric: tabular-nums; }
.verval { display: block; margin-top: 6px; color: var(--accent-text, #f5c400); font-weight: 700; overflow-wrap: anywhere; direction: ltr; unicode-bidi: isolate; }
.charge-hero {
  display: flex; flex-direction: column; gap: 12px; padding: 20px 18px 18px;
  background: var(--surface); border: 1px solid var(--accent-border); border-radius: 22px;
  box-shadow: var(--shadow-hero);
}
.state { margin: 8px 0 0; font-size: 48px; line-height: 1; font-weight: 720; letter-spacing: -0.03em; color: var(--text); }
.charge-hero .state { margin: 0; font-size: 38px; line-height: 1.08; font-weight: 800; }
.state.small { font-size: 28px; }
.fault { margin: 0; align-self: flex-start; padding: 5px 12px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface-2); color: var(--text-2); font-size: 13px; font-weight: 600; }
.fault.on { background: var(--accent-grad, #f5c400); color: var(--on-accent, #000); border-color: var(--accent, #f5c400); font-weight: 750; }
.times { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.times.three { grid-template-columns: 1fr 1fr 1fr; }
.times div, .clockbox, .linkbox { background: var(--surface, #111); border: 1px solid var(--border); border-radius: 18px; padding: 14px 16px; box-shadow: var(--shadow-card); }
.times.three div { padding: 14px 10px; }
.times small, .clockbox small, .linkbox small { display: block; color: var(--accent-text, #f5c400); font-size: 12px; font-weight: 650; letter-spacing: 0.04em; }
.times strong { display: block; margin-top: 6px; font-size: 22px; font-weight: 750; color: var(--text); font-variant-numeric: tabular-nums; }
.times.three strong { font-size: 16px; }
.clockbox { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.clockbox b { font-weight: 650; font-size: 15px; text-align: end; color: var(--text); font-variant-numeric: tabular-nums; }
[dir="rtl"] .field { direction: ltr; text-align: end; }
[dir="rtl"] .device small { direction: ltr; unicode-bidi: isolate; }
.linkbox { display: flex; flex-direction: column; gap: 6px; }
.linkbox strong { font-size: 16px; color: var(--text); }
.linkbox span { color: var(--text-2); font-size: 14px; }
.grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.cell { background: var(--surface, #111); border: 1px solid var(--border); border-radius: 18px; padding: 13px 8px; text-align: center; box-shadow: var(--shadow-card); }
.cell b { display: inline-block; padding: 2px 10px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-text, #f5c400); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; }
.cell strong { display: block; margin-top: 8px; font-size: 21px; font-weight: 750; color: var(--text); font-variant-numeric: tabular-nums; }
.cell small { color: var(--text-3); font-size: 12px; }
.ocpp { margin: 0; }
.ocpp.off { color: var(--text-3); }
.ocpp.busy, .ocpp.on { color: var(--accent-text, #f5c400); }
.ocpp.on { font-weight: 700; }
.row, .card.toggle { display: flex; justify-content: space-between; align-items: center; gap: 14px; background: var(--surface, #111); border: 1px solid var(--border); border-radius: 18px; padding: 14px 16px; box-shadow: var(--shadow-card); }
.row strong, .row small, .card.toggle strong, .card.toggle small { display: block; }
.row strong, .card.toggle strong { font-size: 16px; font-weight: 680; color: var(--text); }
.row small, .card.toggle small { margin-top: 4px; color: var(--text-3); font-size: 13px; line-height: 1.4; }
.row input[type="checkbox"], .card.toggle input[type="checkbox"] {
  flex: none; -webkit-appearance: none; appearance: none; direction: ltr;
  width: 46px; height: 27px; margin: 0; border-radius: 999px; border: 1px solid var(--border-strong);
  background: var(--switch-off, #2a3142); position: relative; cursor: pointer;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}
.row input[type="checkbox"]::after, .card.toggle input[type="checkbox"]::after {
  content: ""; position: absolute; top: 2px; left: 2px; width: 21px; height: 21px;
  border-radius: 50%; background: var(--switch-knob, #fff); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
  transition: transform 0.18s ease;
}
.row input[type="checkbox"]:checked, .card.toggle input[type="checkbox"]:checked {
  background: var(--accent, #f5c400); border-color: var(--accent, #f5c400);
}
.row input[type="checkbox"]:checked::after, .card.toggle input[type="checkbox"]:checked::after {
  transform: translateX(19px);
}
.row.check { width: 100%; text-align: start; color: inherit; }
.tick { flex: none; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border: 2px solid var(--border-strong, #666); border-radius: 7px; background: var(--surface-3); }
.tick.on { background: var(--accent, #f5c400); border-color: var(--accent, #f5c400); }
.tick.on::after { content: ""; width: 6px; height: 11px; margin-top: -2px; border: solid var(--on-accent, #000); border-width: 0 2.5px 2.5px 0; transform: rotate(45deg); }
.pin-warn { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 30; display: flex; align-items: center; justify-content: center; padding: 24px; background: var(--mask, rgba(0, 0, 0, 0.78)); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.pin-warn-box { display: flex; flex-direction: column; gap: 18px; width: 100%; max-width: 360px; padding: 22px 18px 18px; background: var(--surface-sheet, #161616); border: 1px solid var(--warn, #f0a020); border-radius: 20px; box-shadow: var(--shadow-sheet); }
.pin-warn-text { margin: 0; font-size: 17px; font-weight: 700; line-height: 1.45; text-align: center; color: var(--warn, #f0a020); }
.lte-form { display: flex; flex-direction: column; gap: 8px; }
.lte-form .verkey { margin-top: 4px; }
.lte-show { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-2); }
.lte-show input { width: 18px; height: 18px; accent-color: var(--accent, #f5c400); }
select.field { font: inherit; color: inherit; -webkit-appearance: none; appearance: none; padding-inline-end: 40px; background-image: var(--chevron); background-repeat: no-repeat; background-position: right 14px center; }
[dir="rtl"] select.field { background-position: left 14px center; }
select.field option { background: var(--surface, #111); color: var(--text, #fff); }
.lte-stat { display: flex; flex-direction: column; padding: 6px 16px; }
.lte-stat p { margin: 0; padding: 11px 0; display: flex; justify-content: space-between; align-items: baseline; gap: 16px; border-bottom: 1px solid var(--border-2, #222); }
.lte-stat p:last-child { border-bottom: 0; }
.lte-stat small { flex: none; color: var(--text-3); }
.lte-stat b { color: var(--accent-text, #f5c400); font-weight: 650; text-align: end; overflow-wrap: anywhere; direction: ltr; unicode-bidi: isolate; }
.zones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; direction: ltr; }
.zone { border-radius: 13px; padding: 12px 4px; border: 1px solid var(--border-strong, #555); background: var(--surface, #000); color: var(--text, #fff); font-size: 15px; font-weight: 550; font-variant-numeric: tabular-nums; white-space: nowrap; box-shadow: var(--shadow-card); }
.zone.on { background: var(--accent-grad, #f5c400); color: var(--on-accent, #000); border-color: var(--accent, #f5c400); font-weight: 750; box-shadow: var(--accent-shadow); }
.zone.busy { border-color: var(--accent, #f5c400); }
.zone:disabled { opacity: 0.6; }
.zone.on:disabled { opacity: 1; }
/* 屏幕颜色：每格前面一个色块；选中的那一格用它自己的颜色做底。 */
.swatch { display: inline-block; width: 14px; height: 14px; border-radius: 50%; margin-inline-end: 6px; vertical-align: -2px; background: var(--theme, var(--accent, #f5c400)); border: 1.5px solid var(--border-strong); }
.zones.themes { grid-template-columns: repeat(2, 1fr); direction: inherit; }
.zone.theme { white-space: normal; padding: 12px 6px; }
.zone.theme.on { background: var(--theme); border-color: var(--theme); color: #090b10; box-shadow: none; }
.zone.theme.on .swatch { border-color: #090b10; background: #090b10; }
.zone.theme.busy { border-color: var(--theme); }
.pair, .links { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.pair.iot-kind { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.pair.iot-kind button { padding-inline: 5px; overflow-wrap: anywhere; }
.links { grid-template-columns: repeat(3, 1fr); }
.go, .ghost, .links button, .pair button { border-radius: 15px; padding: 14px 10px; border: 1px solid var(--accent-border, #f5c400); transition: transform 0.1s ease, opacity 0.15s ease; -webkit-tap-highlight-color: transparent; }
.go:active:not(:disabled), .ghost:active:not(:disabled), .links button:active:not(:disabled), .pair button:active:not(:disabled) { transform: scale(0.985); }
.go { background: #f5c400; background: var(--accent-grad, #f5c400); border-color: var(--accent, #f5c400); color: var(--on-accent, #000); font-weight: 750; box-shadow: var(--accent-shadow); }
.ghost, .links button, .pair button { background: var(--surface, #000); color: var(--text, #fff); font-weight: 600; box-shadow: var(--shadow-card); }
.links button.go, .pair button.go { background: #f5c400; background: var(--accent-grad, #f5c400); border-color: var(--accent, #f5c400); color: var(--on-accent, #000); font-weight: 750; box-shadow: var(--accent-shadow); }
.label { margin: 6px 2px 0; color: var(--accent-text, #f5c400); font-size: 13px; font-weight: 680; letter-spacing: 0.02em; }
.field { width: 100%; background: var(--surface-3, #111); border: 1.5px solid var(--border-strong, #333); border-radius: 14px; padding: 13px 14px; color: var(--text); outline: none; transition: border-color 0.15s ease, box-shadow 0.15s ease; }
.field:focus { border-color: var(--accent, #f5c400); box-shadow: 0 0 0 3px var(--accent-soft); }
.wip-grid { display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr); align-items: center; gap: 8px 14px; }
.wip-row { display: contents; }
.wip-row span { max-width: 40vw; color: var(--text-2, #fff); font-size: 15px; line-height: 1.3; overflow-wrap: anywhere; }
.wip-row .field { min-width: 0; padding: 12px 14px; }
.field.url-field { display: block; font: inherit; color: inherit; line-height: 1.4; resize: none; min-height: calc(2.8em + 30px);
  field-sizing: content; overflow-wrap: anywhere; }
.field.bad { border-color: var(--danger, #e5484d); }
.file { display: none; }
.ota-progress { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; background: var(--surface); border: 1px solid var(--border); border-radius: 18px; box-shadow: var(--shadow-card); }
.ota-track { height: 10px; background: var(--surface-2, #222); border-radius: 999px; overflow: hidden; }
.ota-fill { height: 100%; background: var(--accent-grad, #f5c400); border-radius: 999px; transition: width 0.2s linear; }
.ota-time { margin: 0; color: var(--accent-text, #f5c400); font-size: 22px; font-weight: 750; font-variant-numeric: tabular-nums; }
.profile-log { max-height: 280px; overflow: auto; background: var(--surface, #111); border: 1px solid var(--border); border-radius: 18px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; box-shadow: var(--shadow-card); }
.profile-log p { margin: 0; line-height: 1.4; }
.profile-log .ok { color: var(--accent-text, #f5c400); font-weight: 600; }
.profile-log .bad { color: var(--danger, #fff); }
.profile-log .run { color: var(--text-2); }
/* 2.8.0 底部标签栏：固定在底部，让出 iOS 的 Home 条（safe-area），旧 WebView 不认 env() 时用前一句。 */
.app.tabbed { padding-bottom: 96px; padding-bottom: calc(96px + env(safe-area-inset-bottom)); }
.tabbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 20; display: grid; grid-template-columns: repeat(3, 1fr);
  background: var(--tabbar-bg, #0a0a0a); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border-top: 1px solid var(--border, #262626);
  padding: 4px 8px 8px; padding: 4px calc(8px + env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) calc(8px + env(safe-area-inset-left)); }
.tab { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
  min-height: 56px; padding: 6px 2px 2px; background: none; border: 0; color: var(--text-3, #8c8c8c); font-size: 12px; line-height: 1.2;
  -webkit-tap-highlight-color: transparent; transition: color 0.15s ease; }
.tab svg { width: 24px; height: 24px; flex: none; }
.tab span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab.on { color: #f5c400; color: var(--accent-text, #f5c400); font-weight: 700; }
.tab.on::before { content: ""; position: absolute; top: -5px; left: 28%; right: 28%; height: 3px; border-radius: 0 0 3px 3px; background: var(--accent, #f5c400); }
.tab:active { opacity: 0.7; }
/* 设置页：分组列表 */
.settings { gap: 8px; }
.group-title { margin: 12px 6px 2px; color: var(--accent-text, #f5c400); font-size: 13px; font-weight: 700; letter-spacing: 0.04em; }
.group-title:first-child { margin-top: 0; }
.group { display: flex; flex-direction: column; background: var(--surface, #111); border: 1px solid var(--border, #2a2a2a); border-radius: 18px; overflow: hidden; box-shadow: var(--shadow-card); }
.group > .card.device { border: 0; border-radius: 0; background: transparent; padding: 14px 16px; box-shadow: none; }
.group > .card.device + .card.device { border-top: 1px solid var(--border-2, #232323); }
.group > .card.device small { font-size: 13px; }
.group > .card.device em:not(.ver) { flex: none; white-space: nowrap; }
.group > button.card.device:active { background: var(--surface-active, #1a1a1a); transform: none; }
.settings .alone { margin-top: 10px; }
.appver { margin: 2px 0 0; text-align: center; color: var(--text-3, #8c8c8c); font-size: 12px; line-height: 1.4; letter-spacing: 0.02em; overflow-wrap: anywhere; }
.appver bdi { font-variant-numeric: tabular-nums; }
.scan-dock .scan-ver { margin: -4px 0 0; padding: 4px 0 0; cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.scan-dock .scan-ver:active { color: var(--text-2, #b0b0b0); }
.powerby { margin: -10px 0 0; text-align: center; color: #5f6368; color: var(--text-3, #5f6368); opacity: 0.75; font-size: 10px; line-height: 1.3; letter-spacing: 0.04em; user-select: none; -webkit-user-select: none; }
@media (max-height: 560px) {
  .scan-dock { gap: 8px; }
  .scan-dock .scan-ver { margin-top: -2px; padding-top: 0; }
  .powerby { margin-top: -6px; }
}
/* 「保存」按钮上的结果（save-btn.js）：保持高于 .go 和 .zone.on，各皮肤下清晰可辨。 */
.save.save-busy, .save.save-ok, .save.save-restart, .save.save-fail { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.save.save-busy:disabled { opacity: 0.6; }
.save.save-ok, .save.save-restart, .save.save-ok:disabled, .save.save-restart:disabled { background: #3ecf6b; background: var(--ok-bg, #3ecf6b); border-color: var(--ok-bg, #3ecf6b); color: var(--on-ok, #000); box-shadow: none; font-weight: 750; opacity: 1; }
.save.save-fail, .save.save-fail:disabled { background: #ff5a4d; background: var(--danger-bg, #ff5a4d); border-color: var(--danger-bg, #ff5a4d); color: var(--on-danger, #000); box-shadow: none; font-weight: 750; opacity: 1; }
.save-why { margin: -6px 2px 0; font-size: 13px; line-height: 1.4; color: var(--text-2, #fff); }
.save-why.bad { color: #ff6b5e; opacity: 1; }
.save-why.bad { color: var(--danger, #ff6b5e); font-weight: 550; }
</style>
