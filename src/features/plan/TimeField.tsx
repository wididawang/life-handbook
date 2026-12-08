// 表单里的时间字段：平时显示 HH:mm，点一下弹滚轮。
// 系统自带的 time picker 各家一个样、还爱跳键盘，统一换成同一个滚轮。

import { useState } from 'react';
import TimeWheel from '../../ui/TimeWheel';

interface Props {
  value: string;
  title?: string;
  onChange: (value: string) => void;
}

export default function TimeField({ value, title, onChange }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="tf-btn" onClick={() => setOpen(true)}>
        {value}
      </button>
      {open && (
        <TimeWheel
          title={title ?? '选择时间'}
          value={value}
          original={value}
          onCancel={() => setOpen(false)}
          onConfirm={(next) => {
            setOpen(false);
            if (next !== value) onChange(next);
          }}
        />
      )}
    </>
  );
}
