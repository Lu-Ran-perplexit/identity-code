package dev.local.identitycode;

import android.net.Uri;

/** The three official app destinations used by the approved preview and QuickPickup. */
enum Merchant {
    CAINIAO("菜鸟", "com.cainiao.wireless", "cainiao://router/station_code"),
    TAOBAO("淘宝", "com.taobao.taobao", "taobao://m.taobao.com/tbopen/index.html?h5Url="
            + Uri.encode("https://pages-fast.m.taobao.com/wow/z/uniapp/1011717/"
            + "last-mile-fe/end-collect-platform/identity-code")),
    PINDUODUO("拼多多", "com.xunmeng.pinduoduo",
            "pinduoduo://com.xunmeng.pinduoduo/mdkd/package?tab=ID_CODE&entry_source=11");

    final String label;
    final String packageName;
    final Uri destination;

    Merchant(String label, String packageName, String destination) {
        this.label = label;
        this.packageName = packageName;
        this.destination = Uri.parse(destination);
    }

    static Merchant forDestination(Uri uri) {
        for (Merchant merchant : values()) {
            if (merchant.destination.equals(uri)) return merchant;
        }
        return null;
    }
}
