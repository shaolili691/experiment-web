import { useWatch } from 'react-hook-form';
import { useInput } from 'react-admin';

const UnitInput = ({ source, arrayName = 'items' }) => {
  const { field } = useInput({ source });
  const sourceName = field.name;
  const match = sourceName.match(/^items\.(\d+)\./) || sourceName.match(/^packagingItems\.(\d+)\./);
  const index = match ? Number(match[1]) : 0;

  const material = useWatch({ name: `${arrayName}.${index}.material` });
  const unit = material?.unit || "";

  return (
    <div style={{ width: '100%', display: 'flex', alignItems: 'center', marginTop: -15 }}>
      <label style={{ minWidth: 30, fontWeight: 'bold', fontSize: '0.9rem', color: '#555', marginRight: 12 }}>
        单位
      </label>
      <span
        style={{
          padding: '6px 12px',
          border: '1px solid #ccc',
          borderRadius: '6px',
          backgroundColor: '#f9f9f9',
          minHeight: '50px',
          maxHeight: '50px',
          lineHeight: '40px',
          color: '#333',
          boxSizing: 'border-box',
          display: 'inline-block',
          width: '100%',
        }}
      >
        {unit}
      </span>
    </div>
  );
};

export default UnitInput;
