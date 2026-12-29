/* 蓝牙协议的能力位：固件告诉手机 App 自己有哪些协议功能。
 *
 * 放在每秒推送（和 STATUS 的应答）ACK SYS 的第 11 个字段，大写十六进制，最低位是 bit 0
 * （M01/文档/04-协议/M01蓝牙协议.md 4.3 节）。App 的兼容框架（APP/ui/src/m01/fw-compat.js）
 * 收到能力位就只看能力位；1.3.4 以前的固件（1.3.3 及更早）没有这个字段，App 按 ACK SYS 第 1 个字段的版本号查
 * 自己的能力表。规则和登记步骤见 M01/文档/04-协议/App固件兼容框架.md。
 *
 * 位号和 App 能力表（fw-compat.js 的 CAPS）一一对应，App 的 node 测试逐个核对：
 *   - 分配了就不改、不复用；
 *   - 去掉某项功能时把它从 BLE_CAPS 里拿掉，位号留空，App 自动按"没有"处理；
 *   - 新功能占下一个位号，同时在 App 的能力表加一行（since 写这次的版本号）。 */
#ifndef BLE_CAPS_H
#define BLE_CAPS_H

#define BLE_CAP_PORTS_X         0u   /* 1.1.0 每秒推送 ACK PORTX */
#define BLE_CAP_PAY_INFO        1u   /* 1.1.0 ACK PORT、ACK ORD 行尾的离线刷卡金额 */
#define BLE_CAP_PAY_RULES       2u   /* 1.1.0 PAYGET / PAYSET */
#define BLE_CAP_PARALLEL        3u   /* 1.2.0 PARGET / PARSET（含只保存不重启） */
#define BLE_CAP_ORDER_PAGING    4u   /* 1.2.0 ACK ORDN、带参数的 ORDGET */
#define BLE_CAP_AUTH_GATE       5u   /* 1.3.0 通过 AUTH 才收命令 */
#define BLE_CAP_WRITE_QUOTA     6u   /* 1.3.0 写用户页的命令有额度 */
#define BLE_CAP_OCPP_WSS        7u   /* 1.3.0 OCPPSET 认 wss:// */
#define BLE_CAP_ADV_DIAG        8u   /* 1.3.0 ADVGET */
#define BLE_CAP_PAY_HOLD        9u   /* 1.3.2 PAYSET 第 3 个参数（低载多久停止） */
#define BLE_CAP_SNAPSHOT        10u  /* 1.3.2 SNAPGET / ACK SNAP */
#define BLE_CAP_WSCAN_ANYTIME   11u  /* 1.3.2 WiFi 开关关着也能 WSCAN，先回 ACK 再扫 */
#define BLE_CAP_AP_HEX          12u  /* 1.3.2 AP <信号>⇥<热点名十六进制> */
#define BLE_CAP_WIFI_IP         13u  /* 3.05.00 WIPGET / WIPSET：WiFi 的 IP 设置（DHCP / 手动） */
#define BLE_CAP_OCPP_MODE       14u  /* 3.05.00 OCPPMODEGET / OCPPMODESET：OCPP 默认系统 / 自定义（固件 3.05.01 起才有；
                                      * since 只给没有能力位的老固件用，不能晚于 App 3.05） */
#define BLE_CAP_DIP_LIVE        15u  /* 3.07.00 拨码 1 蓝牙 / WiFi 二选一、实时切换：蓝牙模式下 WIFISWSET、OCPPSWSET、LTESET、
                                      * WJOIN 只保存（回 OK，不联网），WSCAN 照扫；开关的 GET 回保存的值
                                      * （固件 3.07.01 起才有；since 只给没有能力位的老固件用，不能晚于 App 3.07） */

#define BLE_CAP_PORT_QR         16u  /* 3.08.00 M02 迪文屏版，按逻辑端口设置、查询二维码 */
#define BLE_CAP_DWIN_PANEL      17u  /* 3.08.00 J7 迪文屏固件 */
#define BLE_CAP_DIGITAL_PANEL   18u  /* 3.08.00 J7 数字触摸板固件 */

#define BLE_CAP_FACTORY         20u  /* 3.11.00 */
#define BLE_CAP_BASIC           19u  /* 3.09.00 BASICGET / BASICSET */

/* 所有机型共有的能力。J7 只报告编入的驱动，二维码配置只在 M02 迪文屏版报告。 */
#define BLE_CAPS  ((1uL << BLE_CAP_PORTS_X) | (1uL << BLE_CAP_PAY_INFO) | (1uL << BLE_CAP_PAY_RULES) | \
                   (1uL << BLE_CAP_PARALLEL) | (1uL << BLE_CAP_ORDER_PAGING) |                       \
                   (1uL << BLE_CAP_AUTH_GATE) | (1uL << BLE_CAP_WRITE_QUOTA) |                       \
                   (1uL << BLE_CAP_OCPP_WSS) | (1uL << BLE_CAP_ADV_DIAG) |                           \
                   (1uL << BLE_CAP_PAY_HOLD) | (1uL << BLE_CAP_SNAPSHOT) |                           \
                   (1uL << BLE_CAP_WSCAN_ANYTIME) | (1uL << BLE_CAP_AP_HEX) |                       \
                   (1uL << BLE_CAP_WIFI_IP) | (1uL << BLE_CAP_OCPP_MODE) |                        \
                   (1uL << BLE_CAP_DIP_LIVE) | (1uL << BLE_CAP_BASIC) | (1uL << BLE_CAP_FACTORY))
#define BLE_CAPS_DIGITAL  (BLE_CAPS | (1uL << BLE_CAP_DIGITAL_PANEL))
#define BLE_CAPS_DWIN     (BLE_CAPS | (1uL << BLE_CAP_DWIN_PANEL))
#define BLE_CAPS_M02_DWIN (BLE_CAPS_DWIN | (1uL << BLE_CAP_PORT_QR))

#endif /* BLE_CAPS_H */
