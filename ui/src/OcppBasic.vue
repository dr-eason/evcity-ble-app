<template>
  <div class="basic-settings">
    <p class="label">{{ tr('OCPP 联网认证', 'OCPP Basic authentication') }}</p>
    <p class="note">{{ tr('ws:// 明文传输账号密码，建议使用 wss://。仅连接可信平台，换平台前先停用认证。', 'ws:// exposes your credentials. Use wss:// and disable authentication before switching servers.') }}</p>
    <template v-if="ready">
      <button class="save" :class="{ go: on }" :disabled="busy" role="switch" :aria-checked="on"
              @click="on = !on; note = ''">{{ on ? tr('认证已开启', 'Authentication on') : tr('认证已关闭', 'Authentication off') }}</button>
      <label class="label">{{ tr('账号（留空使用路径末段，默认六位 SN）', 'Username (blank uses URL suffix, normally the six-digit SN)') }}
        <input v-model="user" class="field" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="busy" />
      </label>
      <label class="label">{{ tr('新密码', 'New password') }}
        <input v-model="password" type="password" class="field" dir="ltr" autocomplete="new-password" :disabled="busy || clear"
               :placeholder="stored ? tr('已设置，留空保留', 'Saved. Leave blank to keep') : tr('尚未设置', 'No password set')" />
      </label>
      <label v-if="stored && !on" class="note">
        <input type="checkbox" :checked="clear" :disabled="busy" @change="clear = $event.target.checked; password = ''" />
        {{ tr('保存时清除已存密码', 'Delete stored password on save') }}
      </label>
      <button class="go save" :disabled="busy" @click="save">{{ tr('保存认证设置', 'Save authentication') }}</button>
    </template>
    <p v-if="note" class="note" role="status">{{ note }}</p>
    <button v-if="supported && !ready && !busy" @click="read()">{{ tr('重新读取', 'Retry') }}</button>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
const props = defineProps({ lang: String, ask: Function, supported: Boolean });
const emit = defineEmits(["busy"]);
const tr = (zh, en) => props.lang === "zh" ? zh : en;
const ready = ref(false), busy = ref(false), stored = ref(false), on = ref(false);
const user = ref(""), password = ref(""), clear = ref(false), note = ref("");
let alive = true;
watch(on, () => { clear.value = false; });
onBeforeUnmount(() => { alive = false; password.value = ""; emit("busy", false); });
function working(value) {
  busy.value = value;
  if (alive) emit("busy", value);
}
async function read(saved = false) {
  const upgrade = tr("请升级充电桩固件至 3.09.00 或以上。", "Upgrade unsupported firmware to 3.09.00 or later.");
  if (!props.supported) { note.value = upgrade; return; }
  working(true);
  note.value = tr("正在读取认证状态", "Reading authentication status");
  const reply = await props.ask("BASICGET", line => /^ACK BASIC /.test(line), 3000);
  if (!alive) return;
  const match = /^ACK BASIC ([01]) ([01]) (?:-|U([!-~]{1,24}))$/.exec(reply);
  ready.value = !!match;
  if (match) {
    on.value = match[1] === "1";
    stored.value = match[2] === "1";
    user.value = match[3] || "";
    clear.value = false;
    note.value = saved ? tr("已保存，下次连接使用新设置", "Saved for the next connection") : "";
  } else {
    note.value = tr("未读到认证状态。", "No response. ") + upgrade;
  }
  working(false);
}
async function save() {
  if (!ready.value || busy.value) return;
  if (!/^[!-9;-~]{0,24}$/.test(user.value)) {
    note.value = tr("账号最多 24 个可见 ASCII 字符，不能含空格或冒号", "Use up to 24 printable ASCII characters, excluding spaces and colons");
    return;
  }
  if (!/^[!-~]{0,40}$/.test(password.value) || (on.value && !stored.value && !password.value)) {
    note.value = tr("密码需 1–40 个可见 ASCII 字符，不含空格", "Use 1–40 printable ASCII characters without spaces");
    return;
  }
  working(true);
  note.value = tr("正在保存", "Saving");
  const op = clear.value && !on.value ? "C" : password.value ? "S" + password.value : "K";
  password.value = "";
  const reply = await props.ask(["BASICSET", Number(on.value), user.value, op].join("\t"),
    line => /^ACK BASICSET /.test(line), 5000);
  if (!alive) return;
  if (reply === "ACK BASICSET OK") return read(true);
  note.value = tr("保存未确认，请在空闲时检查管理员权限、连接和输入后重试", "Save unconfirmed. Retry when idle and check admin access, connection and input.");
  ready.value = false;
  working(false);
}
onMounted(() => read());
</script>

<style scoped>
.basic-settings { margin-top: 1.25rem; padding-top: .5rem; border-top: 1px solid #8885; }
.basic-settings label { display: block; margin: .8rem 0; }
.basic-settings .field { display: block; margin-top: .4rem; }
</style>
